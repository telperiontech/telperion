package plan

import (
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// requireBase makes the packages depend on publish-base.yml, and checks
// every commit as ok unless the test says otherwise.
func requireBase(h *harness, pkgs ...string) {
	h.t.Helper()
	c := testCatalog()
	for i := range c.Packages {
		if slices.Contains(pkgs, c.Packages[i].Name) {
			c.Packages[i].Requires = []catalog.Requirement{{GitHubActions: &catalog.GitHubActions{Workflow: "publish-base.yml"}}}
		}
	}
	if err := h.st.SaveCatalog(h.ctx, c); err != nil {
		h.t.Fatal(err)
	}
	h.plat.prereq = map[string]model.Check{}
}

var (
	basePending  = model.Check{State: model.Pending, Detail: "in progress for aaaaaaa", URL: "https://github.example.com/run/1", SHA: head}
	baseExpected = model.Check{State: model.Pending, Detail: "expected a run for commit1, none started yet", SHA: "commit1", Expected: true}
	baseFailed   = model.Check{State: model.Failed, Detail: "failed for aaaaaaa", URL: "https://github.example.com/run/2", SHA: head}
)

func TestPreviewShowsPrerequisites(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	req := Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"}

	ok, err := h.r.Preview(h.ctx, req)
	if err != nil || len(ok.Errors) > 0 || len(ok.Warnings) > 0 || len(ok.Steps[0].Waits) > 0 {
		t.Fatalf("ok preview = %+v %v", ok, err)
	}
	if r := ok.Steps[0].Requires; len(r) != 1 || r[0].Workflow != "publish-base.yml" || r[0].State != model.OK || h.plat.prereqAsks[0] != head {
		t.Errorf("requires = %+v, asked %v", r, h.plat.prereqAsks)
	}

	h.plat.prereq[head] = basePending
	pending, _ := h.r.Preview(h.ctx, req)
	want := "waits for publish-base.yml (in progress for aaaaaaa)"
	if len(pending.Errors) > 0 || !slices.Contains(pending.Warnings, "lib: "+want) || !slices.Contains(pending.Steps[0].Waits, want) {
		t.Errorf("pending preview: errors %v, warnings %v, waits %v", pending.Errors, pending.Warnings, pending.Steps[0].Waits)
	}
	if pending.Fingerprint != ok.Fingerprint {
		t.Error("a pending prerequisite changed the fingerprint")
	}

	h.plat.prereq[head] = baseFailed
	failed, _ := h.r.Preview(h.ctx, req)
	if !slices.Contains(failed.Errors, "lib: publish-base.yml failed for aaaaaaa: re-run it, then preview again") {
		t.Errorf("failed preview errors = %v", failed.Errors)
	}
	if failed.Fingerprint == ok.Fingerprint {
		t.Error("a failed prerequisite kept the fingerprint")
	}
	if _, _, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: ok.Fingerprint}, nil); !errors.Is(err, ErrMoved) && !errors.Is(err, ErrInvalid) {
		t.Errorf("start with a failed prerequisite = %v", err)
	}

	h.plat.prereq, h.plat.prereqErr = map[string]model.Check{}, errors.New("rate limited")
	unread, _ := h.r.Preview(h.ctx, req)
	if len(unread.Errors) > 0 || !strings.Contains(strings.Join(unread.Warnings, "\n"), "lib: cannot check publish-base.yml (checked again when the step fires): rate limited") {
		t.Errorf("unreadable preview: errors %v, warnings %v", unread.Errors, unread.Warnings)
	}
	if len(unread.Steps[0].Requires) != 0 {
		t.Errorf("an unread check is shown: %+v", unread.Steps[0].Requires)
	}
}

func TestPreviewWithoutRequiresAsksNothing(t *testing.T) {
	h := newHarness(t)
	h.plat.prereq = map[string]model.Check{}
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"}); len(p.Steps[0].Requires) != 0 || len(h.plat.prereqAsks) != 0 {
		t.Errorf("requires %+v, asked %v", p.Steps[0].Requires, h.plat.prereqAsks)
	}
}

func TestReleaseWaitsForAPendingPrerequisite(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	h.plat.prereq[head] = basePending
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.pass()
	if s := h.step(id); s.State != model.StepTriggering || s.Detail != "waits for publish-base.yml (in progress for aaaaaaa)" || len(h.plat.fired) != 0 {
		t.Fatalf("while pending: %+v, fired %d", s, len(h.plat.fired))
	}
	h.now = h.now.Add(30 * time.Minute) // a running workflow is waited for past ExpectTimeout
	h.pass()
	if s := h.step(id); s.State != model.StepTriggering || len(h.plat.fired) != 0 {
		t.Fatalf("still pending: %+v", s)
	}
	h.plat.prereq[head] = model.Check{State: model.OK}
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || len(h.plat.fired) != 1 || h.plat.fired[0].Commit != head {
		t.Errorf("once ok: %+v, fired %+v", s, h.plat.fired)
	}
}

func TestPendingPrerequisiteStallsAfterStallTimeout(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	h.plat.prereq[head] = basePending
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.pass()
	h.now = h.now.Add(StallTimeout + time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || !strings.Contains(s.Detail, "waits for publish-base.yml") {
		t.Errorf("after StallTimeout: %+v", s)
	}
}

func TestReleaseStopsOnAFailedPrerequisiteAndResumes(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.plat.prereq[head] = baseFailed // failed between the preview and the pass
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "publish-base.yml failed for aaaaaaa: re-run it, then resume" || len(h.plat.fired) != 0 {
		t.Fatalf("failed: %+v, fired %d", s, len(h.plat.fired))
	}
	h.plat.prereq[head] = model.Check{State: model.OK}
	if err := h.r.resume(h.ctx, id); err != nil {
		t.Fatal(err)
	}
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || len(h.plat.fired) != 1 {
		t.Errorf("after resume: %+v, fired %d", s, len(h.plat.fired))
	}
}

func TestReleaseRetriesAnUnreadablePrerequisite(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.plat.prereqErr = errors.New("rate limited")
	h.pass()
	if s := h.step(id); s.State != model.StepTriggering || s.Detail != "cannot check publish-base.yml, retrying: rate limited" {
		t.Fatalf("unreadable: %+v", s)
	}
	h.plat.prereqErr = nil
	h.pass()
	if s := h.step(id); s.State != model.StepRunning {
		t.Errorf("readable again: %+v", s)
	}
}

// TestChainWaitsForTheRunItsCommitStarts: update-deps commits a package.json,
// which starts the base workflow; the release that needs it waits for that
// run at the new commit, and fails when it does not start.
func TestChainWaitsForTheRunItsCommitStarts(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "app")
	p, err := h.r.Preview(h.ctx, Request{Plan: wave(model.ViaCommit)})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if !slices.Contains(p.Warnings, "app: checked again at the commit it tags; the steps it needs may start publish-base.yml") {
		t.Errorf("warnings = %v", p.Warnings)
	}
	h.plat.prereq["commit1"] = baseExpected
	id := h.start(Request{Plan: wave(model.ViaCommit)})
	h.pass()
	h.now = h.now.Add(time.Minute)
	h.chain("lib", "1.1.0")
	h.pass()
	app := h.stepOf(id, "app")
	if app.State != model.StepTriggering || app.Detail != "waits for publish-base.yml (expected a run for commit1, none started yet)" || len(h.plat.fired) != 1 {
		t.Fatalf("app after the commit: %+v, fired %d", app, len(h.plat.fired))
	}

	h.now = h.now.Add(ExpectTimeout / 2)
	h.pass()
	if app := h.stepOf(id, "app"); app.State != model.StepTriggering {
		t.Fatalf("app before ExpectTimeout: %+v", app)
	}
	h.plat.prereq["commit1"] = model.Check{State: model.Pending, Detail: "queued for commit1", SHA: "commit1"} // it started
	h.now = h.now.Add(ExpectTimeout)
	h.pass()
	if app := h.stepOf(id, "app"); app.State != model.StepTriggering {
		t.Fatalf("app with a started run: %+v", app)
	}
	h.plat.prereq["commit1"] = model.Check{State: model.OK}
	h.pass()
	if app := h.stepOf(id, "app"); app.State != model.StepRunning || h.plat.fired[1].Commit != "commit1" {
		t.Errorf("app once built: %+v, fired %+v", app, h.plat.fired)
	}
}

func TestExpectedRunThatNeverStartsFails(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	h.plat.prereq[head] = model.Check{State: model.Pending, Detail: "expected a run for aaaaaaa, none started yet", SHA: head, Expected: true}
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.pass()
	h.now = h.now.Add(ExpectTimeout - time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepTriggering {
		t.Fatalf("before ExpectTimeout: %+v", s)
	}
	h.now = h.now.Add(2 * time.Minute)
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "the expected publish-base.yml run for aaaaaaa did not start within 10m0s" {
		t.Errorf("after ExpectTimeout: %+v", s)
	}
}

func TestAdoptedTagSkipsTheCheckUnlessItsBuildFailed(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	h.plat.refs.Tags = append(h.plat.refs.Tags, adapter.Tag{Name: "lib-v1.1.0", Commit: "tagged"})
	h.plat.prereq["tagged"] = baseFailed
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Version: "1.1.0"})
	h.pass()
	if s := h.step(id); s.State != model.StepRunning || !s.Adopted || slices.Contains(h.plat.prereqAsks, "tagged") {
		t.Fatalf("adopted: %+v, asked %v", s, h.plat.prereqAsks)
	}

	// The same tag with a failed build: the re-run waits for the base.
	h2 := newHarness(t)
	requireBase(h2, "lib")
	h2.plat.refs.Tags = append(h2.plat.refs.Tags, adapter.Tag{Name: "lib-v1.1.0", Commit: "tagged"})
	h2.observe(model.Obs{Package: "lib", Version: "1.1.0", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.1.0", Stage: model.Built, State: model.Failed, Detail: "failure"})
	h2.plat.prereq["tagged"] = basePending
	p, _ := h2.r.Preview(h2.ctx, Request{Kind: model.StepRelease, Package: "lib", Version: "1.1.0"})
	if len(p.Steps) != 1 || len(p.Steps[0].Requires) != 1 || len(p.Steps[0].Waits) != 1 {
		t.Fatalf("preview of a failed adopted build = %+v", p)
	}
	id = h2.start(Request{Kind: model.StepRelease, Package: "lib", Version: "1.1.0"})
	h2.pass()
	if s := h2.step(id); s.State != model.StepTriggering || len(h2.plat.reruns) != 0 || !strings.HasPrefix(s.Detail, "waits for publish-base.yml") {
		t.Fatalf("failed adopted build while pending: %+v, reruns %v", s, h2.plat.reruns)
	}
	h2.plat.prereq["tagged"] = model.Check{State: model.OK}
	h2.now = h2.now.Add(time.Minute) // the build failed before the re-run fires
	h2.pass()
	if s := h2.step(id); s.State != model.StepRunning || len(h2.plat.reruns) != 1 {
		t.Errorf("once ok: %+v, reruns %v", s, h2.plat.reruns)
	}
}

func TestRerunWaitsForAPendingPrerequisite(t *testing.T) {
	h := newHarness(t)
	requireBase(h, "lib")
	h.observe(model.Obs{Package: "lib", Version: "1.0.0", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.0.0", Stage: model.Built, State: model.Failed, Detail: "failure"})
	h.plat.prereq["b"] = basePending // lib-v1.0.0 is at b
	req := Request{Kind: model.StepRerun, Package: "lib", Version: "1.0.0"}
	p, _ := h.r.Preview(h.ctx, req)
	if len(p.Errors) > 0 || len(p.Steps[0].Requires) != 1 || !slices.Contains(p.Steps[0].Waits, "waits for publish-base.yml (in progress for aaaaaaa)") {
		t.Fatalf("re-run preview = %+v", p)
	}
	id := h.start(req)
	h.pass()
	if s := h.step(id); s.State != model.StepTriggering || len(h.plat.reruns) != 0 {
		t.Fatalf("re-run while pending: %+v, reruns %v", s, h.plat.reruns)
	}
	h.plat.prereq["b"] = baseFailed
	h.pass()
	if s := h.step(id); s.State != model.StepFailed || s.Detail != "publish-base.yml failed for aaaaaaa: re-run it, then resume" {
		t.Errorf("re-run with a failed prerequisite: %+v", s)
	}
}
