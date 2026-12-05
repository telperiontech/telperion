package report

import (
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
)

func TestPreviewShowsTheReleaseNotes(t *testing.T) {
	p := plan.Preview{
		Title:       "release lib 1.1.0",
		Steps:       []plan.StepPreview{{Step: model.Step{Key: "lib", Notes: "### Features\n\n- a feature\n\n"}, Action: "release lib 1.0.0 → 1.1.0"}},
		Warnings:    []string{"look first"},
		Fingerprint: "fp",
	}
	got := Preview(p, nil)
	want := "- release lib 1.0.0 → 1.1.0\n\nRelease notes of lib:\n### Features\n\n- a feature\n\nWarnings:\n- look first\n"
	if !strings.Contains(got, want) {
		t.Errorf("Preview =\n%s\nwant it to hold\n%s", got, want)
	}
}
