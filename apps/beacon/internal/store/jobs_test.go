package store

import (
	"context"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestSaveJobs(t *testing.T) {
	ctx := context.Background()
	st, now := openTest(t)
	started := now.Add(-time.Minute)
	build := model.Job{ID: "11", Run: "77", Attempt: 1, Name: "build", Status: "in_progress", Started: started,
		Steps: []model.JobStep{{Number: 1, Name: "Set up job", Status: "in_progress", Started: started}}}
	queued := model.Job{ID: "12", Run: "77", Attempt: 1, Name: "deploy", Status: "queued", Steps: []model.JobStep{}}

	if changed, err := st.SaveJobs(ctx, "lib", "1.0.0", []model.Job{queued, build}); err != nil || !changed {
		t.Fatalf("first save = %v %v, want changed", changed, err)
	}
	if changed, _ := st.SaveJobs(ctx, "lib", "1.0.0", []model.Job{queued, build}); changed {
		t.Error("the same jobs again changed something")
	}
	build.Steps[0].Status, build.Steps[0].Conclusion = "completed", "success"
	if changed, _ := st.SaveJobs(ctx, "lib", "1.0.0", []model.Job{queued, build}); !changed {
		t.Error("a finished step is not a change")
	}

	// A re-run: the failed job gets a new id; the earlier attempt stays.
	rerun := build
	rerun.ID, rerun.Attempt = "21", 2
	if _, err := st.SaveJobs(ctx, "lib", "1.0.0", []model.Job{rerun}); err != nil {
		t.Fatal(err)
	}

	jobs, err := st.Jobs(ctx, "lib", "1.0.0")
	if err != nil {
		t.Fatal(err)
	}
	var order []string
	for _, j := range jobs {
		order = append(order, j.ID)
	}
	if want := []string{"11", "12", "21"}; !equal(order, want) {
		t.Errorf("order = %v, want %v (by attempt, started before queued)", order, want)
	}
	if s := jobs[0].Steps; len(s) != 1 || s[0].Conclusion != "success" || !s[0].Started.Equal(started) {
		t.Errorf("steps = %+v", s)
	}
	if !jobs[1].Started.IsZero() {
		t.Errorf("queued job start = %v, want none", jobs[1].Started)
	}
	if other, _ := st.Jobs(ctx, "lib", "2.0.0"); len(other) != 0 {
		t.Errorf("another version's jobs = %+v", other)
	}
}
