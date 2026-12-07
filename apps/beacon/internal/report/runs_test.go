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

func TestPreviewListsEveryRequiresCheck(t *testing.T) {
	p := plan.Preview{
		Steps: []plan.StepPreview{
			{Step: model.Step{Key: "api"}, Action: "release api 1.0.0 → 1.1.0", Requires: []model.Check{
				{Workflow: "publish-base.yml", State: model.OK, Detail: "no changes to its paths since 1a1cdcc"},
				{Workflow: "lint.yml", State: model.Pending, Detail: "running for abc1234", URL: "https://example.com/runs/1"},
				{Workflow: "e2e.yml", State: model.Failed},
			}},
			{Step: model.Step{Key: "web"}, Action: "deploy web 1.0.0 on prod"},
		},
		Fingerprint: "fp",
	}
	got := Preview(p, nil)
	want := "- release api 1.0.0 → 1.1.0\n" +
		"  requires publish-base.yml: ok (no changes to its paths since 1a1cdcc)\n" +
		"  requires lint.yml: pending (running for abc1234) https://example.com/runs/1\n" +
		"  requires e2e.yml: failed\n" +
		"- deploy web 1.0.0 on prod\n\nfingerprint: fp\n"
	if got != want {
		t.Errorf("Preview =\n%s\nwant\n%s", got, want)
	}
}
