package store

import (
	"context"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestTimeline(t *testing.T) {
	ctx := context.Background()
	st, now := openTest(t)

	// History of 1.2.0 from before the run: the release step still sees it
	// (it is its version's), the deploy step does not.
	if _, err := st.Observe(ctx, []model.Obs{
		{Package: "gate", Version: "1.2.0", Stage: model.Deployed, Target: "main", State: model.Failed, Detail: "old"},
	}); err != nil {
		t.Fatal(err)
	}
	*now = now.Add(time.Minute)

	release := model.Step{Key: "gate", Type: model.StepRelease, Package: "gate", Version: "1.2.0", Until: model.Published, State: model.StepReady}
	deploy := model.Step{Key: "live", Type: model.StepDeploy, Package: "gate", Version: "1.2.0", Target: "main", State: model.StepWaiting}
	id, err := st.CreateRun(ctx, model.Run{Title: "t", Source: "ui", Actor: "admin", Steps: []model.Step{release, deploy}})
	if err != nil {
		t.Fatal(err)
	}

	*now = now.Add(time.Second)
	release.State, release.URL, release.Detail = model.StepRunning, "https://github.com/o/r/releases/tag/gate-v1.2.0", "release created"
	save(t, st, id, release)
	save(t, st, id, release) // unchanged: not logged again
	*now = now.Add(time.Second)
	if _, err := st.Observe(ctx, []model.Obs{
		{Package: "gate", Version: "1.2.0", Stage: model.Built, State: model.Pending, At: *now, Ref: "4242"},
		{Package: "gate", Version: "1.2.0", Stage: model.Deployed, Target: "other", State: model.OK, At: *now},
	}); err != nil {
		t.Fatal(err)
	}
	*now = now.Add(time.Second)
	release.Detail = "built: pending"
	save(t, st, id, release)
	*now = now.Add(time.Second)
	deploy.State, deploy.DeployID, deploy.Detail = model.StepRunning, "dep-1", "deployment started"
	save(t, st, id, deploy)
	*now = now.Add(time.Second)
	if _, err := st.Observe(ctx, []model.Obs{
		{Package: "gate", Version: "1.2.0", Stage: model.Deployed, Target: "main", State: model.OK, At: *now},
	}); err != nil {
		t.Fatal(err)
	}

	run, err := st.Run(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	tl, err := st.Timeline(ctx, run)
	if err != nil {
		t.Fatal(err)
	}

	got := summary(tl["gate"].Entries)
	want := []string{"step ready", "step running release created", "stage built pending 4242", "step running built: pending"}
	if !equal(got, want) {
		t.Errorf("release timeline = %q, want %q", got, want)
	}
	got = summary(tl["live"].Entries)
	want = []string{"step waiting", "step running deployment started dep-1", "stage deployed ok"}
	if !equal(got, want) {
		t.Errorf("deploy timeline = %q, want %q", got, want)
	}
	if tl["live"].Entries[2].Target != "main" {
		t.Errorf("deploy stage entry = %+v", tl["live"].Entries[2])
	}
}

func save(t *testing.T, st *Store, run int64, s model.Step) {
	t.Helper()
	if err := st.SaveStep(context.Background(), run, s); err != nil {
		t.Fatal(err)
	}
}

func summary(entries []TimelineEntry) []string {
	out := []string{}
	for _, e := range entries {
		s := e.Kind
		if e.Stage != "" {
			s += " " + string(e.Stage)
		}
		s += " " + e.State
		for _, x := range []string{e.Detail, e.Ref} {
			if x != "" {
				s += " " + x
			}
		}
		out = append(out, s)
	}
	return out
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
