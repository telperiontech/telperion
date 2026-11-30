package plan

import (
	"slices"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestReleaseFollowsTheCIJobs(t *testing.T) {
	h := newHarness(t)
	id := h.start(Request{Kind: model.StepRelease, Package: "lib", Bump: "patch"})
	h.pass()
	if len(h.plat.jobAsks) != 0 {
		t.Fatalf("jobs asked before a CI run was seen: %v", h.plat.jobAsks)
	}

	h.now = h.now.Add(time.Minute)
	started := h.now
	h.plat.jobs = []model.Job{{ID: "1", Name: "build", Status: "in_progress", Started: started,
		Steps: []model.JobStep{{Number: 1, Name: "Set up job", Status: "completed", Conclusion: "success"}}}}
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Tagged, State: model.OK},
		model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.Pending, Ref: "77"})
	h.pass()
	if !slices.Equal(h.plat.jobAsks, []string{"77"}) {
		t.Fatalf("asks = %v, want the run's jobs once", h.plat.jobAsks)
	}
	if jobs, _ := h.st.Jobs(h.ctx, "lib", "1.0.1"); len(jobs) != 1 || jobs[0].Run != "77" || jobs[0].Done() {
		t.Fatalf("recorded jobs = %+v", jobs)
	}

	h.now = h.now.Add(5 * time.Second)
	h.pass()
	if len(h.plat.jobAsks) != 1 {
		t.Errorf("asked again within StatusEvery: %v", h.plat.jobAsks)
	}

	// The run ends between two asks: its jobs are read at once, so their
	// final states are kept.
	h.now = h.now.Add(time.Second)
	h.plat.jobs[0].Status, h.plat.jobs[0].Conclusion, h.plat.jobs[0].Completed = "completed", "success", h.now
	h.observe(model.Obs{Package: "lib", Version: "1.0.1", Stage: model.Built, State: model.OK, Ref: "77"})
	h.pass()
	if len(h.plat.jobAsks) != 2 {
		t.Fatalf("asks = %v, want one more when the run ended", h.plat.jobAsks)
	}
	if jobs, _ := h.st.Jobs(h.ctx, "lib", "1.0.1"); len(jobs) != 1 || !jobs[0].Done() || jobs[0].State() != model.OK {
		t.Fatalf("recorded jobs = %+v", jobs)
	}

	h.now = h.now.Add(time.Minute)
	h.pass()
	if len(h.plat.jobAsks) != 2 {
		t.Errorf("asked after every job had finished: %v", h.plat.jobAsks)
	}

	tl, err := h.st.Timeline(h.ctx, h.run(id))
	if err != nil {
		t.Fatal(err)
	}
	var jobLines []string
	for _, e := range tl[h.step(id).Key].Entries {
		if e.Kind == "job" {
			jobLines = append(jobLines, e.Job+" "+e.State+" "+e.Detail)
		}
	}
	if want := []string{"build pending started", "build ok success"}; !slices.Equal(jobLines, want) {
		t.Errorf("job entries = %q, want %q", jobLines, want)
	}
	if jobs := tl[h.step(id).Key].Jobs; len(jobs) != 1 || len(jobs[0].Steps) != 1 {
		t.Errorf("history jobs = %+v", jobs)
	}
}
