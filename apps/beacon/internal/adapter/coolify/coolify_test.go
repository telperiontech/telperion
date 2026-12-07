package coolify

import (
	"context"
	"slices"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestRunning(t *testing.T) {
	f := &fakeCoolify{tag: "1.4.0", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d2", status: "finished", version: "1.4.0"},
		{uuid: "d1", status: "finished", version: "1.3.1"},
	}}
	rt, d := f.runtime(t)
	obs, err := rt.Running(context.Background(), "gate", d)
	if err != nil || len(obs) != 1 {
		t.Fatalf("obs = %+v %v", obs, err)
	}
	if o := obs[0]; o.Version != "1.4.0" || o.State != model.OK || !o.Exclusive || o.Target != "main" || o.Detail != "running:healthy" {
		t.Errorf("obs = %+v", o)
	}
}

// The running version is that of the newest finished deployment, not the
// configured tag: while a deployment is queued the old version still runs.
func TestRunningWhileDeploying(t *testing.T) {
	f := &fakeCoolify{tag: "1.5.0", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d3", status: "in_progress", version: "1.5.0"},
		{uuid: "d2", status: "finished", version: "1.4.0"},
	}}
	rt, d := f.runtime(t)
	obs, err := rt.Running(context.Background(), "gate", d)
	if err != nil || len(obs) != 1 || obs[0].Version != "1.4.0" || obs[0].State != model.OK {
		t.Fatalf("obs = %+v %v, want 1.4.0 ok only", obs, err)
	}
}

// Without a finished deployment in the history, the configured tag runs.
func TestRunningWithoutHistory(t *testing.T) {
	f := &fakeCoolify{tag: "v2.0.0", status: "exited:unhealthy"}
	rt, d := f.runtime(t)
	obs, err := rt.Running(context.Background(), "gate", d)
	if err != nil || len(obs) != 1 || obs[0].Version != "2.0.0" || obs[0].State != model.Failed {
		t.Fatalf("obs = %+v %v", obs, err)
	}
}

func TestDeploy(t *testing.T) {
	f := &fakeCoolify{tag: "1.4.0", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d1", status: "finished", version: "1.4.0"},
		{uuid: "dep-skipped", status: "skipped", version: "1.4.0"},
	}}
	rt, d := f.runtime(t)
	ctx := context.Background()

	if ref, err := rt.Deploy(ctx, "gate", d, "1.4.0"); err != nil || ref.ID != "" || len(f.patches) != 0 {
		t.Errorf("deploying the running version = %+v %v (patches %v), want adopted", ref, err, f.patches)
	}
	ref, err := rt.Deploy(ctx, "gate", d, "1.5.0")
	if err != nil || ref.ID != "dep-new-1" || f.tag != "1.5.0" {
		t.Fatalf("deploy = %+v %v (tag %s)", ref, err, f.tag)
	}
	if st, detail, err := rt.DeployStatus(ctx, d, ref); err != nil || st != model.Pending || detail != "queued" {
		t.Errorf("status = %s %s %v", st, detail, err)
	}
	f.history[0].status = "finished"
	if st, detail, err := rt.DeployStatus(ctx, d, ref); err != nil || st != model.OK || detail != "finished" {
		t.Errorf("status = %s %s %v, want ok", st, detail, err)
	}
	// Coolify skipped the deployment: the version will not run.
	if st, _, err := rt.DeployStatus(ctx, d, adapter.DeployRef{ID: "dep-skipped"}); err != nil || st != model.Failed {
		t.Errorf("skipped status = %s %v, want failed", st, err)
	}
}

// Coolify 4.7 rolls a deployment back when the new container is unhealthy:
// the deployment fails, the image tag stays on the new version and the
// application status is the old container's (running:healthy).
func TestRolledBackDeployment(t *testing.T) {
	f := &fakeCoolify{tag: "1.3.1", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d1", status: "finished", version: "1.3.1"},
	}}
	rt, d := f.runtime(t)
	ctx := context.Background()

	ref, err := rt.Deploy(ctx, "rtcpeer-api", d, "1.4.0")
	if err != nil || ref.ID == "" || f.tag != "1.4.0" {
		t.Fatalf("deploy = %+v %v (tag %s)", ref, err, f.tag)
	}
	// Right after the PATCH, before the deployment ran: 1.3.1 still runs.
	if obs, err := rt.Running(ctx, "rtcpeer-api", d); err != nil || len(obs) != 1 || obs[0].Version != "1.3.1" {
		t.Errorf("while queued: %+v %v, want 1.3.1 running", obs, err)
	}

	f.history[0].status = "failed"
	obs, err := rt.Running(ctx, "rtcpeer-api", d)
	if err != nil || len(obs) != 2 {
		t.Fatalf("after the rollback: %+v %v", obs, err)
	}
	if o := obs[0]; o.Version != "1.3.1" || o.State != model.OK || !o.Exclusive {
		t.Errorf("running = %+v, want 1.3.1 ok", o)
	}
	if o := obs[1]; o.Version != "1.4.0" || o.State != model.Failed || o.Exclusive || o.Ref != ref.ID ||
		o.Detail != "deployment failed; 1.3.1 runs" || o.URL == "" {
		t.Errorf("failed = %+v, want 1.4.0 failed", o)
	}

	st, detail, err := rt.DeployStatus(ctx, d, ref)
	if err != nil || st != model.Failed || detail != "failed; image tag set back to 1.3.1" {
		t.Errorf("status = %s %q %v", st, detail, err)
	}
	if f.tag != "1.3.1" || !slices.Equal(f.patches, []string{"1.4.0", "1.3.1"}) {
		t.Errorf("tag = %s (patches %v), want set back to 1.3.1", f.tag, f.patches)
	}

	// The same version deploys again: it does not run.
	again, err := rt.Deploy(ctx, "rtcpeer-api", d, "1.4.0")
	if err != nil || again.ID == "" || f.started != 2 {
		t.Errorf("deploying 1.4.0 again = %+v %v (started %d), want a new deployment", again, err, f.started)
	}
}

// A rolled-back deployment from before Beacon restored tags (the tag still
// names the failed version) does not make Deploy adopt that version.
func TestDeployAfterRollbackWithStaleTag(t *testing.T) {
	f := &fakeCoolify{tag: "1.4.0", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d2", status: "failed", version: "1.4.0"},
		{uuid: "d1", status: "finished", version: "1.3.1"},
	}}
	rt, d := f.runtime(t)
	ref, err := rt.Deploy(context.Background(), "rtcpeer-api", d, "1.4.0")
	if err != nil || ref.ID == "" || f.started != 1 {
		t.Errorf("deploy = %+v %v (started %d), want a new deployment", ref, err, f.started)
	}
}

// A failed deployment whose tag someone has changed since is left alone.
func TestFailedDeploymentKeepsANewerTag(t *testing.T) {
	f := &fakeCoolify{tag: "1.5.0", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d2", status: "failed", version: "1.4.0"},
		{uuid: "d1", status: "finished", version: "1.3.1"},
	}}
	rt, d := f.runtime(t)
	st, detail, err := rt.DeployStatus(context.Background(), d, adapter.DeployRef{ID: "d2"})
	if err != nil || st != model.Failed || detail != "failed" || len(f.patches) != 0 {
		t.Errorf("status = %s %q %v (patches %v)", st, detail, err, f.patches)
	}
}

func TestDeploymentTag(t *testing.T) {
	for _, c := range []struct {
		dep  deployment
		want string
	}{
		{deployment{ImageTag: "v1.2.0"}, "v1.2.0"},
		{deployment{Logs: `[{"output":"Starting deployment of registry.example.com:5000/acme/svc:v1.2.3-community to localhost."}]`}, "v1.2.3-community"},
		{deployment{Logs: `[{"output":"Starting deployment of registry.example.com:5000/acme/svc to localhost."}]`}, ""},
		{deployment{Logs: `not json`}, ""},
	} {
		if got := c.dep.tag(); got != c.want {
			t.Errorf("tag(%+v) = %q, want %q", c.dep, got, c.want)
		}
	}
}

// With a tag template, Deploy writes the rendered tag and Running reads the
// version back through it.
func TestTagTemplate(t *testing.T) {
	f := &fakeCoolify{tag: "1.3.1-community", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d1", status: "finished", version: "1.3.1-community"},
	}}
	rt, d := f.runtime(t)
	d.Coolify.Tag = "{version}-community"
	ctx := context.Background()

	if obs, err := rt.Running(ctx, "svc", d); err != nil || len(obs) != 1 || obs[0].Version != "1.3.1" {
		t.Fatalf("running = %+v %v, want 1.3.1", obs, err)
	}
	if ref, err := rt.Deploy(ctx, "svc", d, "1.3.1"); err != nil || ref.ID != "" || len(f.patches) != 0 {
		t.Errorf("deploying the running version = %+v %v (patches %v), want adopted", ref, err, f.patches)
	}
	ref, err := rt.Deploy(ctx, "svc", d, "1.4.0")
	if err != nil || ref.ID == "" || f.tag != "1.4.0-community" {
		t.Fatalf("deploy = %+v %v (tag %s), want 1.4.0-community", ref, err, f.tag)
	}
	f.history[0].status = "failed"
	obs, err := rt.Running(ctx, "svc", d)
	if err != nil || len(obs) != 2 || obs[0].Version != "1.3.1" || obs[1].Version != "1.4.0" || obs[1].Detail != "deployment failed; 1.3.1 runs" {
		t.Fatalf("after the rollback: %+v %v", obs, err)
	}
	if st, detail, err := rt.DeployStatus(ctx, d, ref); err != nil || st != model.Failed || detail != "failed; image tag set back to 1.3.1-community" {
		t.Errorf("status = %s %q %v", st, detail, err)
	}
	if f.tag != "1.3.1-community" {
		t.Errorf("tag = %s, want set back to 1.3.1-community", f.tag)
	}
}

// Moving an application onto a template: the plain tag it runs is no version
// of the template, and the first deploy writes the template's tag even for
// the version that runs.
func TestTagTemplateOnAForeignTag(t *testing.T) {
	f := &fakeCoolify{tag: "1.3.1", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d1", status: "finished", version: "1.3.1"},
	}}
	rt, d := f.runtime(t)
	d.Coolify.Tag = "{version}-community"
	ctx := context.Background()

	if obs, err := rt.Running(ctx, "svc", d); err == nil || !strings.Contains(err.Error(), `"1.3.1"`) {
		t.Errorf("running = %+v %v, want an error naming the tag", obs, err)
	}
	if ref, err := rt.Deploy(ctx, "svc", d, "1.3.1"); err != nil || ref.ID == "" || f.tag != "1.3.1-community" {
		t.Errorf("deploy = %+v %v (tag %s), want a deployment of 1.3.1-community", ref, err, f.tag)
	}
}

// Without a template, the application's "v" tag style is kept.
func TestDefaultTagStyle(t *testing.T) {
	f := &fakeCoolify{tag: "v1.3.1", status: "running:healthy", history: []fakeDeployment{
		{uuid: "d1", status: "finished", version: "v1.3.1"},
	}}
	rt, d := f.runtime(t)
	ctx := context.Background()
	if obs, err := rt.Running(ctx, "svc", d); err != nil || obs[0].Version != "1.3.1" {
		t.Errorf("running = %+v %v, want 1.3.1", obs, err)
	}
	if _, err := rt.Deploy(ctx, "svc", d, "1.4.0"); err != nil || f.tag != "v1.4.0" {
		t.Errorf("deploy: %v (tag %s), want v1.4.0", err, f.tag)
	}
}
