package plan

import (
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestReleaseRunsToTheEndOfTheChain(t *testing.T) {
	h := newHarness(t)
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	if err != nil || len(p.Steps) != 1 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Version != "1.1.0" || s.From != "1.0.0" || s.Tag != "lib-v1.1.0" || s.Commit != head ||
		s.Until != model.Published || p.Major || s.Action != "tag lib-v1.1.0" {
		t.Errorf("step = %+v", s)
	}
	if _, _, err := h.r.Start(h.ctx, p.Request, Confirm{Fingerprint: "stale"}, nil); !errors.Is(err, ErrMoved) {
		t.Errorf("a stale fingerprint started: %v", err)
	}
	if major, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "major"}); !major.Major {
		t.Error("a major release is not marked")
	} else if _, _, err := h.r.Start(h.ctx, major.Request, Confirm{Fingerprint: major.Fingerprint}, nil); !errors.Is(err, ErrConfirm) {
		t.Errorf("a major release started without its confirmation: %v", err)
	}

	id := h.start(p.Request)
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || s.Commit != head || len(h.plat.fired) != 1 {
		t.Fatalf("after firing: %+v, fired %d", s, len(h.plat.fired))
	}
	if prev := h.plat.fired[0].PreviousTag; prev != "lib-v1.0.0" {
		t.Errorf("previous tag = %q, want the package's own latest tag", prev)
	}
	h.pass()
	if len(h.plat.fired) != 1 {
		t.Fatal("fired twice")
	}

	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "lib", Version: "1.1.0", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.1.0", Stage: model.Built, State: model.OK})
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || s.Detail != "published: missing" {
		t.Errorf("before publishing: %+v", s)
	}
	h.observe(model.Obs{Package: "lib", Version: "1.1.0", Stage: model.Published, State: model.OK})
	h.pass()
	run, _ := h.st.Run(h.ctx, id)
	if run.State != model.RunDone || run.Steps[0].State != model.StepDone {
		t.Errorf("run = %+v", run)
	}
	if ok, _, _ := h.st.Lock(h.ctx, packageLock("lib"), 99, "other"); !ok {
		t.Error("the package lock was not released")
	}
}

func TestBuildFailureFailsTheStep(t *testing.T) {
	h := newHarness(t)
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	h.pass()
	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.Failed, Detail: "failure"})
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "built failed: failure" {
		t.Errorf("step = %+v", s)
	}
}

func TestPackageLockBlocksASecondRun(t *testing.T) {
	h := newHarness(t)
	first := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	second := h.start(Request{Kind: model.StepRelease, Package: "lib", Version: "2.0.0"})
	h.pass()
	if s := h.step(second); s.State != model.StepBlocked {
		t.Errorf("second = %+v", s)
	}
	if err := h.r.cancel(h.ctx, first); err != nil {
		t.Fatal(err)
	}
	h.pass()
	if s := h.step(second); s.State != model.StepRunning {
		t.Errorf("second after the first was cancelled = %+v", s)
	}
}

func TestRestartWhileFiringDoesNotFireTwice(t *testing.T) {
	h := newHarness(t)
	c := testCatalog()
	c.Packages[0].Release = &catalog.Release{GitHubDispatch: &catalog.GitHubDispatch{Workflow: "release.yml"}}
	if err := h.st.SaveCatalog(h.ctx, c); err != nil {
		t.Fatal(err)
	}
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	s := h.step(id)
	s.State, s.Fired = model.StepTriggering, h.now // stored intent, no answer
	if err := h.st.SaveStep(h.ctx, id, s); err != nil {
		t.Fatal(err)
	}
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || len(h.plat.fired) != 0 {
		t.Errorf("step = %+v, fired %d", s, len(h.plat.fired))
	}
}

func TestTagTimeout(t *testing.T) {
	h := newHarness(t)
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	h.pass()
	h.now = h.now.Add(TagTimeout + time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepFailed {
		t.Errorf("step = %+v", s)
	}
}

func TestDeploy(t *testing.T) {
	h := newHarness(t)
	h.observe(model.Obs{Package: "svc", Version: "1.0.0", Stage: model.Deployed, Target: "main", State: model.OK, Exclusive: true})
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepDeploy, Package: "svc", Target: "nowhere", Version: "1.1.0"}); len(p.Errors) == 0 {
		t.Error("a deploy to an unknown target has no error")
	}
	id := h.start(Request{Kind: model.StepDeploy, Package: "svc", Target: "main", Version: "1.1.0"})
	h.plat.status = model.Pending
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || s.DeployID != "dep-1" || s.From != "1.0.0" || len(h.plat.deployed) != 1 {
		t.Fatalf("step = %+v", s)
	}
	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "svc", Version: "1.1.0", Stage: model.Deployed, Target: "main", State: model.OK, Exclusive: true})
	h.pass()
	if s := h.step(id); s.State != model.StepRunning {
		t.Fatalf("done on the observation while the deployment is pending: %+v", s)
	}
	h.plat.status = model.OK
	h.now = h.now.Add(time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepDone {
		t.Errorf("step = %+v", s)
	}
}

func TestReleaseWithoutDeployStopsBeforeDeployed(t *testing.T) {
	h := newHarness(t)
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Bump: "minor", Deploy: map[string]bool{"main": false}})
	if err != nil || len(p.Errors) > 0 || len(p.Steps) != 1 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Until != model.Published {
		t.Errorf("until = %s, want published (nothing deploys it)", s.Until)
	}
}

func TestReleaseThenDeploy(t *testing.T) {
	h := newHarness(t)
	req := Request{Kind: model.StepRelease, Package: "web", Bump: "minor", Deploy: map[string]bool{"main": true}}
	p, err := h.r.Preview(h.ctx, req)
	if err != nil || len(p.Errors) > 0 || len(p.Steps) != 2 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	rel, dep := p.Steps[0], p.Steps[1]
	if rel.Until != model.Published || dep.Type != model.StepDeploy || dep.Key != "web@main" || dep.Target != "main" ||
		dep.Version != rel.Version || !slices.Equal(dep.Needs, []string{"web"}) || dep.State != model.StepWaiting {
		t.Fatalf("steps = %+v / %+v", rel.Step, dep.Step)
	}
	if want := "release web " + rel.Version + " (minor), then deploy on main"; p.Title != want {
		t.Errorf("title = %q, want %q", p.Title, want)
	}
	if len(p.Warnings) > 0 {
		t.Errorf("warnings = %v", p.Warnings)
	}
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Bump: "minor", Deploy: map[string]bool{"nowhere": true}}); len(p.Errors) == 0 {
		t.Error("a deploy to an unknown target has no error")
	}

	id := h.start(req)
	h.pass()
	if len(h.plat.fired) != 1 || len(h.plat.deployed) != 0 {
		t.Fatalf("fired %d, deployed %d before the release is published", len(h.plat.fired), len(h.plat.deployed))
	}
	h.now = h.now.Add(time.Minute)
	h.chain("web", rel.Version)
	h.plat.status = model.Pending
	for range 3 {
		h.pass()
	}
	run := h.run(id)
	if s := run.Step("web"); s.State != model.StepDone {
		t.Fatalf("release = %+v", *s)
	}
	if s := run.Step("web@main"); s.State != model.StepRunning || s.Version != rel.Version || len(h.plat.deployed) != 1 {
		t.Fatalf("deploy = %+v, deployed %d", *s, len(h.plat.deployed))
	}
}

func TestReleaseUntilDeployedWithoutADeployWarns(t *testing.T) {
	h := newHarness(t)
	plan := model.Plan{Steps: []model.PlanStep{{Key: "web", Type: model.StepRelease, Package: "web", Bump: "minor", Until: model.Deployed}}}
	p, err := h.r.Preview(h.ctx, Request{Plan: &plan})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if !slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.Contains(w, "no step of the plan deploys it") }) {
		t.Errorf("warnings = %v", p.Warnings)
	}
	plan.Steps = append(plan.Steps, model.PlanStep{Key: "live", Type: model.StepDeploy, Package: "web", Target: "main", Needs: []string{"web"}})
	if p, _ := h.r.Preview(h.ctx, Request{Plan: &plan}); slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.Contains(w, "no step of the plan deploys it") }) {
		t.Errorf("warned with a deploy step: %v", p.Warnings)
	}
}

func TestDeployFailure(t *testing.T) {
	h := newHarness(t)
	id := h.start(Request{Kind: model.StepDeploy, Package: "svc", Target: "main", Version: "1.1.0"})
	h.plat.status = model.Failed
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "deployment failed" {
		t.Errorf("step = %+v", s)
	}
}
