package plan

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// noChanges reports whether a preview warns that the package has no changes.
func noChanges(p Preview) bool {
	return slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.Contains(w, "has no changes since") })
}

func TestPreviewCountsUnreleasedCommitsNow(t *testing.T) {
	h := newHarness(t)
	var notices []observe.Notice
	h.r.Publish = func(n observe.Notice) { notices = append(notices, n) }
	// Polled before a push: no changes since lib-v1.0.0.
	if _, err := h.st.SetUnreleased(h.ctx, []model.Unreleased{{Package: "lib", Tag: "lib-v1.0.0", Branch: "main"}}); err != nil {
		t.Fatal(err)
	}
	h.plat.changes = map[string]int{"lib": 2}

	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if u := p.Steps[0].Unreleased; u == nil || *u != 2 || noChanges(p) {
		t.Errorf("unreleased = %v, warnings %v; want 2 and no warning", u, p.Warnings)
	}
	stored, err := h.st.Unreleased(h.ctx)
	if err != nil || stored["lib"].Commits != 2 {
		t.Errorf("stored = %+v %v, want the new count", stored["lib"], err)
	}
	if len(notices) != 1 || !slices.Equal(notices[0].Packages, []string{"lib"}) {
		t.Errorf("notices = %+v, want lib", notices)
	}
}

func TestPreviewWarnsWhenNothingChangedNow(t *testing.T) {
	h := newHarness(t)
	h.plat.changes = map[string]int{"lib": 0}
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"}); !noChanges(p) {
		t.Errorf("warnings = %v, want no changes", p.Warnings)
	}
}

func TestPreviewKeepsTheStoredCountWhenUnchangedOrUnreadable(t *testing.T) {
	h := newHarness(t)
	if _, err := h.st.SetUnreleased(h.ctx, []model.Unreleased{{Package: "lib", Tag: "lib-v1.0.0", Branch: "main", Commits: 4}}); err != nil {
		t.Fatal(err)
	}
	h.plat.changes = map[string]int{}

	h.plat.changesErr = platform.ErrNotModified
	p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	if u := p.Steps[0].Unreleased; u == nil || *u != 4 || len(p.Warnings) > 0 {
		t.Errorf("not modified: unreleased = %v, warnings %v; want the stored 4", u, p.Warnings)
	}

	h.plat.changesErr = errors.New("rate limited")
	p, _ = h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	if u := p.Steps[0].Unreleased; u == nil || *u != 4 || len(p.Warnings) != 1 || !strings.Contains(p.Warnings[0], "rate limited") {
		t.Errorf("error: unreleased = %v, warnings %v; want the stored 4 and a warning", u, p.Warnings)
	}
}
