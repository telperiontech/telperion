package plan

import (
	"slices"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestReleaseChecksItsVersionOnTheRegistry(t *testing.T) {
	h := newHarness(t)
	h.plat.published = map[string]bool{}
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	h.pass()

	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.Pending})
	h.pass()
	if len(h.plat.checks) != 0 {
		t.Fatalf("checked before the build was done: %v", h.plat.checks)
	}

	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.OK})
	h.pass()
	if !slices.Equal(h.plat.checks, []string{"1.0.1"}) {
		t.Fatalf("checks = %v, want one once built", h.plat.checks)
	}
	h.now = h.now.Add(5 * time.Second)
	h.pass()
	if len(h.plat.checks) != 1 {
		t.Errorf("checked again within StatusEvery: %v", h.plat.checks)
	}

	// Published: the check finds it before the version list does, and the
	// step ends without waiting for the list.
	h.now = h.now.Add(15 * time.Second)
	h.plat.published["1.0.1"] = true
	h.pass()
	h.pass()
	if s := h.step(id); s.State != model.StepDone {
		t.Fatalf("step = %+v, want done once the check found the version", s)
	}
	if c, ok, _ := h.st.Check(h.ctx, "lib", "1.0.1"); !ok || c.Count != 2 || c.FoundAt.IsZero() {
		t.Errorf("check sum = %+v", c)
	}
	h.now = h.now.Add(time.Minute)
	h.pass()
	if len(h.plat.checks) != 2 {
		t.Errorf("checked after the step ended: %v", h.plat.checks)
	}

	tl, err := h.st.Timeline(h.ctx, h.run(id))
	if err != nil {
		t.Fatal(err)
	}
	var checks []string
	for _, e := range tl[h.step(id).Key].Entries {
		if e.Kind == "check" {
			checks = append(checks, e.State+" "+e.Detail)
		}
	}
	if want := []string{"pending not on the registry yet", "ok on the registry, after 2 checks"}; !slices.Equal(checks, want) {
		t.Errorf("check entries = %q, want %q", checks, want)
	}
}

func TestNoRegistryCheckWithoutAChecker(t *testing.T) {
	h := newHarness(t) // published is nil: the package's registry has no checker
	h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	h.pass()
	h.now = h.now.Add(time.Minute)
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.OK})
	h.pass()
	if c, ok, _ := h.st.Check(h.ctx, "lib", "1.0.1"); ok {
		t.Errorf("a check was recorded without a checker: %+v", c)
	}
}
