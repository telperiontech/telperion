// Package coolify reads which version an application runs on a Coolify v4
// instance and deploys a version: set the image tag, start a deployment,
// follow its status.
//
// The running version comes from the application's deployment history
// (GET /api/v1/deployments/applications/{uuid}), the newest finished
// deployment; its state from the application's status (GET
// /api/v1/applications/{uuid}), which is the running container's. The
// configured image tag (docker_registry_image_tag) is only the next
// deployment's: a failed deployment leaves it on a version that does not run.
// Checked against Coolify 4.7.10.
package coolify

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/secret"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// Runtime implements adapter.Runtime and adapter.Deployer for the targets of
// a catalog.
type Runtime struct {
	Client  *httpclient.Client
	Targets func(name string) (catalog.Target, bool)
}

var (
	_ adapter.Runtime  = Runtime{}
	_ adapter.Deployer = Runtime{}
)

type application struct {
	Status   string `json:"status"`                    // e.g. running:healthy, exited:unhealthy: the running container's
	ImageTag string `json:"docker_registry_image_tag"` // the configured tag: the next deployment's, not the running one
}

// tag is the image tag of version on the application: the deploy's
// template; by default the bare version, with a "v" prefix when the
// application's tag has one.
func (app application) tag(t catalog.ImageTag, version string) string {
	if t == "" && strings.HasPrefix(app.ImageTag, "v") {
		return "v" + version
	}
	return t.Tag(version)
}

// Running returns the version the application runs: that of its newest
// finished deployment, in the application's state. The configured image tag
// is not it: Deploy sets the tag before the deployment starts, and Coolify
// keeps it when it rolls a failed deployment back. When the newest ended
// deployment did not finish, its version is reported failed as well.
// Versions are read from image tags through the deploy's tag template: an
// application that runs a tag outside it runs no version of the package.
func (rt Runtime) Running(ctx context.Context, pkg string, d catalog.Deploy) ([]model.Obs, error) {
	ro, err := rt.rollout(ctx, d)
	if err != nil {
		return nil, err
	}
	if ro.Running == "" {
		return nil, errors.New("the application reports no image tag (is it a Docker image application?)")
	}
	tags := d.Coolify.Tag.Matcher()
	running, ok := tags.Version(ro.Running)
	if !ok {
		return nil, fmt.Errorf("the application runs image tag %q, which does not fit %q", ro.Running, d.Coolify.Tag.Tag("{version}"))
	}
	obs := []model.Obs{{
		Package: pkg, Version: running, Stage: model.Deployed, Target: d.Target, State: appState(ro.App),
		Detail: ro.App.Status, Exclusive: true,
	}}
	if f := ro.Failed; f != nil {
		if v, ok := tags.Version(f.tag()); ok && v != running {
			obs = append(obs, model.Obs{
				Package: pkg, Version: v, Stage: model.Deployed, Target: d.Target, State: model.Failed,
				Detail: "deployment " + f.Status + "; " + running + " runs", URL: rt.link(d, f.Path), Ref: f.UUID,
			})
		}
	}
	return obs, nil
}

// link is a page of the target's dashboard; "" without a path.
func (rt Runtime) link(d catalog.Deploy, path string) string {
	t, ok := rt.Targets(d.Target)
	if !ok || t.Coolify == nil || path == "" {
		return ""
	}
	return strings.TrimSuffix(t.Coolify.URL, "/") + path
}

func appState(app application) model.State {
	if strings.HasPrefix(app.Status, "running") {
		return model.OK
	}
	return model.Failed
}

func (rt Runtime) app(ctx context.Context, d catalog.Deploy) (application, error) {
	var app application
	err := rt.call(ctx, d, http.MethodGet, "/applications/"+d.Coolify.App, nil, &app)
	return app, err
}

// call makes an API request on the deploy's target and decodes its answer.
func (rt Runtime) call(ctx context.Context, d catalog.Deploy, method, path string, body, out any) error {
	r, err := rt.request(d, method, path, body)
	if err != nil {
		return err
	}
	return rt.Client.JSON(ctx, r, out)
}

// request is an API request on the deploy's target, with its token.
func (rt Runtime) request(d catalog.Deploy, method, path string, body any) (httpclient.Request, error) {
	t, ok := rt.Targets(d.Target)
	if !ok || t.Coolify == nil || d.Coolify == nil {
		return httpclient.Request{}, fmt.Errorf("target %q is not a Coolify target", d.Target)
	}
	tok, err := secret.Value(t.Coolify.Token)
	if err != nil {
		return httpclient.Request{}, err
	}
	h := http.Header{}
	h.Set("Authorization", "Bearer "+tok)
	r := httpclient.Request{Method: method, URL: t.Coolify.URL + "/api/v1" + path, Header: h}
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return httpclient.Request{}, err
		}
		r.Body = bytes.NewReader(b)
		h.Set("Content-Type", "application/json")
	}
	return r, nil
}
