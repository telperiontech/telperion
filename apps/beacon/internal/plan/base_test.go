package plan

import (
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// published observes versions of a package as published only, the way a
// version published by hand (without a tag) shows up.
func (h *harness) published(pkg string, versions ...string) {
	h.t.Helper()
	for _, v := range versions {
		h.observe(model.Obs{Package: pkg, Version: v, Stage: model.Published, State: model.OK})
	}
}

// web has no tag; 0.1.0 was published by hand and the registry made a
// 0.0.0-stage placeholder. A bump starts from 0.1.0, not from "no tag".
func TestBumpStartsFromTheHighestKnownVersion(t *testing.T) {
	for bump, want := range map[string]string{"patch": "0.1.1", "minor": "0.2.0", "major": "1.0.0"} {
		t.Run(bump, func(t *testing.T) {
			h := newHarness(t)
			h.published("web", "0.1.0", "0.0.0-stage")
			p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Bump: bump})
			if err != nil || len(p.Errors) > 0 {
				t.Fatalf("preview = %+v %v", p, err)
			}
			s := p.Steps[0]
			if s.Version != want {
				t.Errorf("version = %s, want %s", s.Version, want)
			}
			if s.Major != (bump == "major") || p.Major != (bump == "major") {
				t.Errorf("major = %v (preview %v), want %v", s.Major, p.Major, bump == "major")
			}
			if s.From != "" {
				t.Errorf("from = %q, want the latest tag (none)", s.From)
			}
		})
	}
}

// A version Beacon knows from any stage counts, and a newer tag wins over an
// older published version.
func TestBumpBaseCountsEveryStage(t *testing.T) {
	h := newHarness(t) // lib is tagged 1.0.0
	h.observe(model.Obs{Package: "lib", Version: "1.0.3", Stage: model.Built, State: model.Failed})
	h.published("lib", "1.0.1", "2.0.0-rc.1")
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Version != "1.0.4" || s.Major || s.From != "1.0.0" {
		t.Errorf("step = %s from %s (major %v), want 1.0.4 from the tag 1.0.0, not major", s.Version, s.From, s.Major)
	}
}

// An exact version must be newer than every known version.
func TestExactVersionMustBeNewerThanTheKnownOnes(t *testing.T) {
	h := newHarness(t)
	h.published("web", "0.1.0", "0.0.0-stage")
	for _, v := range []string{"0.0.1", "0.1.0"} {
		p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Version: v})
		if err != nil {
			t.Fatal(err)
		}
		if len(p.Errors) != 1 || !strings.Contains(p.Errors[0], "not newer than 0.1.0") {
			t.Errorf("%s: errors = %q, want one: not newer than 0.1.0", v, p.Errors)
		}
	}
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Version: "0.1.1"})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("0.1.1: preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Bump != "patch" || s.Major || p.Major {
		t.Errorf("0.1.1: bump %s, major %v, want patch, not major", s.Bump, s.Major)
	}
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Version: "1.0.0"}); !p.Major || len(p.Errors) > 0 {
		t.Errorf("1.0.0: major %v, errors %q, want a major change", p.Major, p.Errors)
	}
}

// A first release, with no version known at all, starts from 0.0.0 and is
// confirmed as a major change, as before.
func TestFirstReleaseIsAMajorChange(t *testing.T) {
	h := newHarness(t)
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Bump: "patch"})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Version != "0.0.1" || !s.Major {
		t.Errorf("step = %s (major %v), want 0.0.1, major", s.Version, s.Major)
	}
}

// 0.x → 0.y keeps semver's reading: the major number stays 0, so it is a
// minor change and needs no separate confirmation.
func TestZeroMinorIsNotMajor(t *testing.T) {
	h := newHarness(t)
	h.published("web", "0.1.0")
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "web", Bump: "minor"})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if s := p.Steps[0]; s.Version != "0.2.0" || s.Major {
		t.Errorf("step = %s (major %v), want 0.2.0, not major", s.Version, s.Major)
	}
}
