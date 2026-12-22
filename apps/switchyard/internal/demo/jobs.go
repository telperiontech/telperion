package demo

import (
	"context"
	"fmt"
	"math/rand/v2"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// kind is a job that the demo's repos run again and again.
type kind struct {
	repo           int64
	workflow, name string
	minutes        int
}

var repos = map[int64]string{1: "acme/shop", 2: "acme/payments", 3: "acme/mobile-app", 4: "acme/infrastructure", 5: "alice/website"}

var kinds = []kind{
	{1, "CI", "test (postgres)", 7}, {1, "CI", "build", 4}, {1, "CI", "lint", 1}, {1, "Deploy", "deploy (staging)", 3},
	{2, "CI", "integration tests", 16}, {2, "CI", "build", 5}, {2, "Nightly", "load test with a rather long name (eu-central, 200 clients)", 42},
	{3, "Release", "android", 21}, {3, "CI", "unit tests", 6}, {4, "Plan", "terraform plan", 2}, {5, "Publish", "build and publish", 3},
}

// labels are where a made-up job can go: one machine each, a self-hosted
// runner nobody declared, and GitHub's own.
var labels = map[string][]string{
	"desktop": {"self-hosted", "desktop-box"}, "laptop": {"self-hosted", "laptop-box"}, "build-box": {"self-hosted", "build-box"},
	"attic": {"self-hosted", "attic"}, "old-mini": {"self-hosted", "old-mini"}, "router": {"self-hosted", "router"},
	match.Unknown: {"self-hosted", "gpu"}, match.Hosted: {"ubuntu-latest"},
}

// Places are the demo's machines with their labels.
func Places() match.Machines {
	var ms match.Machines
	for _, name := range append(Names(), "router") {
		ms = append(ms, match.Machine{Name: name, Labels: labels[name], Router: name == "router"})
	}
	return ms
}

// Jobs makes up the jobs that go with the machines' reports.
type Jobs struct {
	Board *jobs.Board
	store *store.Store
	rand  *rand.Rand
	last  int64 // job id
}

// PastDays is how far the made-up history reaches back.
const PastDays = 14

// NewJobs fills st with a history and returns the jobs of the demo.
func NewJobs(ctx context.Context, st *store.Store, now time.Time) (*Jobs, error) {
	d := &Jobs{store: st, rand: rand.New(rand.NewPCG(1, 2)), last: 9000}
	for id, name := range repos {
		if _, err := st.WatchRepo(ctx, id, name); err != nil {
			return nil, err
		}
	}
	d.Board = jobs.NewBoard(Places(), d.sources(now), nil, now)
	var past []jobs.Job
	places := []string{"desktop", "desktop", "desktop", "build-box", "build-box", "laptop", match.Hosted, match.Unknown}
	for at := now.AddDate(0, 0, -PastDays); at.Before(now.Add(-time.Hour)); at = at.Add(time.Duration(5+d.rand.IntN(70)) * time.Minute) {
		j := d.queue(places[d.rand.IntN(len(places))], at)
		d.start(&j, at.Add(time.Duration(3+d.rand.IntN(200))*time.Second))
		d.end(&j, j.Started.Add(time.Duration(d.length(j))))
		past = append(past, j)
	}
	_, err := st.SaveJobs(ctx, past)
	return d, err
}

func (d *Jobs) sources(now time.Time) []jobs.Source {
	return []jobs.Source{{Owner: "acme", Repos: 4, Read: now}, {Owner: "alice", Repos: 1, Read: now}}
}

func (d *Jobs) length(j jobs.Job) time.Duration {
	i := slices.IndexFunc(kinds, func(k kind) bool { return k.repo == j.RepoID && k.name == j.Name })
	return time.Duration(float64(kinds[i].minutes) * (0.7 + 0.6*d.rand.Float64()) * float64(time.Minute))
}

func (d *Jobs) queue(place string, at time.Time) jobs.Job {
	d.last++
	k := kinds[d.rand.IntN(len(kinds))]
	return jobs.Job{
		ID: d.last, RunID: d.last, Attempt: 1, RepoID: k.repo, Repo: repos[k.repo], Workflow: k.workflow, Name: k.name,
		Branch: []string{"main", "main", "feature/new-checkout", "fix/rounding"}[d.rand.IntN(4)], Labels: labels[place],
		Status: jobs.Queued, Created: at, URL: "https://github.com/telperiontech/telperion/tree/main/apps/switchyard",
	}
}

func (d *Jobs) start(j *jobs.Job, at time.Time) {
	j.Status, j.Started = jobs.Running, at
	j.Runner, j.Group = fmt.Sprintf("runner-%08x", d.rand.Uint32()), "Default"
	if slices.Equal(j.Labels, labels[match.Hosted]) {
		j.Runner, j.Group = fmt.Sprintf("GitHub Actions %d", j.ID), "GitHub Actions"
	}
}

func (d *Jobs) end(j *jobs.Job, at time.Time) {
	conclusions := []string{"success", "success", "success", "success", "success", "success", "success", jobs.Failure, "cancelled", jobs.TimedOut}
	j.Status, j.Conclusion, j.Completed = jobs.Completed, conclusions[d.rand.IntN(len(conclusions))], at
}

// hidden is how many of a machine's busy slots no watched repo explains.
var hidden = map[string]int{"build-box": 1}

// waiting is how many jobs always wait for a place.
var waiting = map[string]int{"build-box": 3, "old-mini": 1, match.Unknown: 1}

// step makes the running jobs fit what the machines just reported.
func (d *Jobs) step(ctx context.Context, reports map[string]machines.Report, now time.Time) error {
	running := map[string]int{match.Hosted: 1, match.Unknown: 1}
	for name, r := range reports {
		running[name] = r.Busy - hidden[name]
	}
	board := d.Board.Now()
	first := len(board.Running) == 0 // they have been at it for a while
	var changed []jobs.Job
	for _, place := range Places().Places() {
		at := func(p jobs.Placed) bool { return p.Place != place }
		active, queued := slices.DeleteFunc(slices.Clone(board.Running), at), slices.DeleteFunc(slices.Clone(board.Queued), at)
		for n := len(active); n > running[place]; n-- { // the oldest first
			j := active[len(active)-n].Job
			d.end(&j, now)
			changed = append(changed, j)
		}
		for n := len(active); n < running[place]; n++ {
			j := d.queue(place, now.Add(-time.Duration(20+d.rand.IntN(400))*time.Second))
			if len(queued) > 0 {
				j, queued = queued[0].Job, queued[1:]
			}
			started := now.Add(-time.Duration(d.rand.IntN(15)) * time.Second)
			if first {
				started = now.Add(-time.Duration(d.rand.IntN(600)) * time.Second)
				j.Created = started.Add(-20 * time.Second)
			}
			d.start(&j, started)
			changed = append(changed, j)
		}
		for n := len(queued); n < waiting[place]; n++ {
			changed = append(changed, d.queue(place, now.Add(-time.Duration(5+d.rand.IntN(900))*time.Second)))
		}
	}
	ended, err := d.store.SaveJobs(ctx, changed)
	if err != nil {
		return err
	}
	d.Board.Update(changed, ended)
	for _, s := range d.sources(now) {
		d.Board.Report(s)
	}
	return nil
}
