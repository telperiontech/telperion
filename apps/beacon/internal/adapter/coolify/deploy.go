package coolify

import (
	"context"
	"errors"
	"net/http"
	"net/url"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Deploy sets the application's image tag to version's (see
// application.tag) and starts a deployment. An application that already runs
// that version (its newest finished deployment, not its configured tag) is
// adopted (the ref has no id).
func (rt Runtime) Deploy(ctx context.Context, _ string, d catalog.Deploy, version string) (adapter.DeployRef, error) {
	ro, err := rt.rollout(ctx, d)
	if err != nil {
		return adapter.DeployRef{}, err
	}
	if running, ok := d.Coolify.Tag.Matcher().Version(ro.Running); ok && running == version && appState(ro.App) == model.OK {
		return adapter.DeployRef{}, nil
	}
	if err := rt.setTag(ctx, d, ro.App.tag(d.Coolify.Tag, version)); err != nil {
		return adapter.DeployRef{}, err
	}
	var res struct {
		Deployments []struct {
			DeploymentUUID string `json:"deployment_uuid"`
		} `json:"deployments"`
	}
	// POST: Coolify answers GET /deploy with 405 since v4.5.
	body := map[string]any{"uuid": d.Coolify.App, "force": false}
	if err := rt.call(ctx, d, http.MethodPost, "/deploy", body, &res); err != nil {
		return adapter.DeployRef{}, err
	}
	if len(res.Deployments) == 0 || res.Deployments[0].DeploymentUUID == "" {
		return adapter.DeployRef{}, errors.New("coolify started no deployment")
	}
	return adapter.DeployRef{ID: res.Deployments[0].DeploymentUUID}, nil
}

// DeployStatus follows a deployment (see deployment.state). A failed one
// puts the application's image tag back to the tag that runs, so that
// Coolify does not start the failed version on its next deployment and the
// version can be deployed again. An adopted deploy (no id) reports the
// application's state.
func (rt Runtime) DeployStatus(ctx context.Context, d catalog.Deploy, ref adapter.DeployRef) (model.State, string, error) {
	if ref.ID == "" {
		app, err := rt.app(ctx, d)
		if err != nil {
			return "", "", err
		}
		return appState(app), app.Status, nil
	}
	var dep deployment
	if err := rt.call(ctx, d, http.MethodGet, "/deployments/"+url.PathEscape(ref.ID), nil, &dep); err != nil {
		return "", "", err
	}
	state := dep.state()
	if state != model.Failed {
		return state, dep.Status, nil
	}
	restored, err := rt.restoreTag(ctx, d, dep.tag())
	switch {
	case err != nil:
		return state, dep.Status + "; the image tag stays on the failed version: " + err.Error(), nil
	case restored != "":
		return state, dep.Status + "; image tag set back to " + restored, nil
	}
	return state, dep.Status, nil
}

// restoreTag sets the image tag back to the running one while it is still
// the failed one; it returns the tag it set ("" when it set none).
func (rt Runtime) restoreTag(ctx context.Context, d catalog.Deploy, failed string) (string, error) {
	ro, err := rt.rollout(ctx, d)
	if err != nil {
		return "", err
	}
	if failed == "" || ro.Running == failed || ro.App.ImageTag != failed {
		return "", nil
	}
	return ro.Running, rt.setTag(ctx, d, ro.Running)
}

func (rt Runtime) setTag(ctx context.Context, d catalog.Deploy, tag string) error {
	return rt.call(ctx, d, http.MethodPatch, "/applications/"+d.Coolify.App,
		map[string]string{"docker_registry_image_tag": tag}, &struct{}{})
}
