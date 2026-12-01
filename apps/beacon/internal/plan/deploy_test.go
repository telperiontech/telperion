package plan

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// A deployment the target rolled back: the target reported the new version
// ok (Coolify's configured tag, with the old container's health) while the
// deployment failed. The step fails; once the target reports the old version
// running and the new one failed, the same version can be deployed again.
func TestDeployRolledBack(t *testing.T) {
	h := newHarness(t)
	h.observe(model.Obs{Package: "svc", Version: "1.0.0", Stage: model.Deployed, Target: "main", State: model.OK, Exclusive: true})
	id := h.start(Request{Kind: model.StepDeploy, Package: "svc", Target: "main", Version: "1.1.0"})
	h.plat.status = model.Pending
	h.pass()

	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "svc", Version: "1.1.0", Stage: model.Deployed, Target: "main", State: model.OK,
		Detail: "running:healthy", Exclusive: true})
	h.pass()
	if s := h.step(id); s.State != model.StepRunning {
		t.Fatalf("the observation finished the step before the deployment did: %+v", s)
	}
	h.plat.status = model.Failed
	h.now = h.now.Add(time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "deployment failed" {
		t.Fatalf("step = %+v, want failed", s)
	}

	// What the Coolify runtime reports after the rollback.
	h.observe(model.Obs{Package: "svc", Version: "1.0.0", Stage: model.Deployed, Target: "main", State: model.OK, Exclusive: true},
		model.Obs{Package: "svc", Version: "1.1.0", Stage: model.Deployed, Target: "main", State: model.Failed, Detail: "deployment failed; 1.0.0 runs"})
	states, err := h.st.States(h.ctx, "svc")
	if err != nil {
		t.Fatal(err)
	}
	deployed := map[string]model.State{}
	for _, r := range states["svc"].Rows {
		if r.Stage == model.Deployed && r.Target == "main" {
			deployed[r.Version] = r.State
		}
	}
	if deployed["1.0.0"] != model.OK || deployed["1.1.0"] != model.Failed {
		t.Errorf("deployed on main = %v, want 1.0.0 ok and 1.1.0 failed", deployed)
	}

	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepDeploy, Package: "svc", Target: "main", Version: "1.1.0"})
	if err != nil || len(p.Errors) > 0 || len(p.Steps) != 1 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Adopted || s.From != "1.0.0" {
		t.Errorf("step = %+v, want a deploy from 1.0.0", s.Step)
	}
	if slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.Contains(w, "nothing is deployed") }) {
		t.Errorf("warnings = %v", p.Warnings)
	}
}
