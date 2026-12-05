package plan

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// packageNotes switches lib to the notes Beacon writes.
func packageNotes(t *testing.T, h *harness) {
	t.Helper()
	c := testCatalog()
	c.Packages[0].Release = &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesPackage}}
	if err := h.st.SaveCatalog(h.ctx, c); err != nil {
		t.Fatal(err)
	}
}

func TestReleaseWritesTheNotesOfThePackage(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	req := Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true}
	p, err := h.r.Preview(h.ctx, req)
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	for _, want := range []string{"### Features", "- a feature ([#7]", "/compare/lib-v1.0.0...lib-v1.1.0", "history of `libs/lib`"} {
		if !strings.Contains(p.Steps[0].Notes, want) {
			t.Errorf("preview notes have no %q:\n%s", want, p.Steps[0].Notes)
		}
	}
	// Sent back unchanged (as a textarea does), they are not kept: Beacon
	// writes them again when the step fires.
	sent := map[string]string{"lib": strings.ReplaceAll(p.Steps[0].Notes, "\n", "\r\n") + "\r\n"}
	id, _, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: p.Fingerprint, Notes: sent}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if s := h.step(id); s.Notes != "" {
		t.Errorf("unchanged notes were stored: %q", s.Notes)
	}
	h.plat.ranges = nil
	h.pass()
	if got := h.plat.ranges; len(got) != 1 || got[0] != "lib-v1.0.0..."+head {
		t.Errorf("listed ranges = %v, want the package's previous tag up to the commit tagged", got)
	}
	if n := h.plat.fired[0].Notes; n != p.Steps[0].Notes {
		t.Errorf("fired notes =\n%s\nwant\n%s", n, p.Steps[0].Notes)
	}
}

func TestEditedNotesAreReleasedAsTheyAre(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	req := Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true}
	p, _ := h.r.Preview(h.ctx, req)
	edited := "### Features\n\n- the feature, said better\n"
	id, _, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: p.Fingerprint, Notes: map[string]string{"lib": edited, "nope": "x"}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if s := h.step(id); s.Notes != edited {
		t.Errorf("stored notes = %q", s.Notes)
	}
	h.plat.ranges = nil
	h.pass()
	if len(h.plat.fired) != 1 || h.plat.fired[0].Notes != edited || len(h.plat.ranges) != 0 {
		t.Errorf("fired %+v, listed %v; want the edited notes, nothing listed", h.plat.fired, h.plat.ranges)
	}
}

func TestANewCommitMovesTheNotes(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	req := Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true}
	p, _ := h.r.Preview(h.ctx, req)
	h.plat.listed = []adapter.Commit{{SHA: "c0ffee", Message: "fix: a late fix"}, {SHA: "f00dfeed", Message: "feat(lib): a feature (#7)"}}
	if _, now, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: p.Fingerprint}, nil); !errors.Is(err, ErrMoved) {
		t.Errorf("a new commit did not move the preview: %v", err)
	} else if !strings.Contains(now.Steps[0].Notes, "a late fix") {
		t.Errorf("the new preview's notes = %q", now.Steps[0].Notes)
	}
}

func TestGeneratedReleaseListsNoCommits(t *testing.T) {
	h := newHarness(t)
	h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.pass()
	if len(h.plat.ranges) != 0 || h.plat.fired[0].Notes != "" {
		t.Errorf("notes: generate listed %v, notes %q; GitHub writes them when it fires", h.plat.ranges, h.plat.fired[0].Notes)
	}
}

func TestAFastReleasePreviewsNoNotes(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	if err != nil || p.Steps[0].Notes != "" || len(h.plat.ranges) != 0 {
		t.Fatalf("fast preview: notes %q, listed %v, %v", p.Steps[0].Notes, h.plat.ranges, err)
	}
	h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "minor"})
	h.pass()
	if n := h.plat.fired[0].Notes; !strings.Contains(n, "- a feature ([#7]") {
		t.Errorf("a fast release fired without Beacon's notes: %q", n)
	}
}

func TestGeneratedNotesInThePreview(t *testing.T) {
	h := newHarness(t)
	req := Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true}
	p, err := h.r.Preview(h.ctx, req)
	if err != nil || p.Steps[0].Notes != "generated from lib-v1.0.0 to "+head {
		t.Fatalf("preview notes = %q %v", p.Steps[0].Notes, err)
	}

	// A pull request merged since moves the preview.
	h.plat.prMerged = " and #8"
	_, now, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: p.Fingerprint}, nil)
	if !errors.Is(err, ErrMoved) || !strings.HasSuffix(now.Steps[0].Notes, "#8") {
		t.Fatalf("new host notes did not move the preview: %v %q", err, now.Steps[0].Notes)
	}

	// Edited, they are released as they are; GitHub is not asked again.
	edited := "## What's Changed\n\n- said better\n"
	id, _, err := h.r.Start(h.ctx, req, Confirm{Fingerprint: now.Fingerprint, Notes: map[string]string{"lib": edited}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if s := h.step(id); s.Notes != edited {
		t.Errorf("stored notes = %q", s.Notes)
	}
	h.pass()
	if h.plat.fired[0].Notes != edited {
		t.Errorf("fired notes = %q", h.plat.fired[0].Notes)
	}
}

func TestTheNotesLeaveOutTheCommitsOfTheRepoSOtherPackages(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	h.plat.listed = []adapter.Commit{
		{SHA: "f00dfeed", Message: "feat(lib): a feature (#7)"},
		{SHA: "c0ffee", Message: "fix(app): a fix of app that touched lib"},
	}
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	if n := p.Steps[0].Notes; !strings.Contains(n, "- a feature ([#7]") || strings.Contains(n, "a fix of app") {
		t.Errorf("notes =\n%s\nwant lib's feature without app's fix", n)
	}
}

func TestNotesOfOnlyOtherPackagesWarn(t *testing.T) {
	h := newHarness(t)
	packageNotes(t, h)
	h.plat.listed = []adapter.Commit{{SHA: "cfd28638eb", Message: "fix(app): place popovers"}}
	p, err := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true})
	if err != nil || len(p.Errors) > 0 {
		t.Fatalf("preview = %+v %v", p, err)
	}
	want := "lib: the notes of lib list no commit of its own: cfd2863 fix(app) touched libs/lib but is scoped to other packages"
	if !slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.HasPrefix(w, want) }) {
		t.Errorf("warnings = %v, want %q", p.Warnings, want)
	}

	h.plat.listed = []adapter.Commit{{SHA: "cfd28638eb", Message: "fix(app,lib): place popovers"}}
	if p, _ := h.r.Preview(h.ctx, Request{Kind: model.StepRelease, Package: "lib", Bump: "minor", Notes: true}); slices.ContainsFunc(p.Warnings, func(w string) bool { return strings.Contains(w, "no commit of its own") }) {
		t.Errorf("warned with a commit scoped to lib too: %v", p.Warnings)
	}
}
