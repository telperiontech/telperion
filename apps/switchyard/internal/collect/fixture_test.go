package collect

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"fmt"
	"log/slog"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/github/githubtest"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

var ctx = context.Background()

var testKey = sync.OnceValue(func() *rsa.PrivateKey {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		panic(err)
	}
	return key
})

// fixture is a collector against a made-up GitHub, on a clock the test moves.
type fixture struct {
	*testing.T
	time  time.Time
	hub   *githubtest.Server
	store *store.Store
	*Collector
	days int
}

func newFixture(t *testing.T) *fixture {
	f := &fixture{T: t, time: time.Now().UTC().Truncate(24 * time.Hour).Add(12 * time.Hour), days: 3}
	f.hub = githubtest.New(func() time.Time { return f.time })
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	f.store = st
	t.Cleanup(func() { st.Close() })
	return f
}

// start starts a collector of the owners, as the server does; again after a
// restart, with the same store.
func (f *fixture) start(owners ...string) {
	f.Helper()
	srv := httptest.NewServer(f.hub)
	f.Cleanup(srv.Close)
	api := github.NewAPI(srv.URL, "test")
	o := Options{
		Store: f.store, HistoryDays: f.days, Log: slog.New(slog.DiscardHandler), Now: func() time.Time { return f.time },
		Machines: match.Machines{{Name: "laptop", Labels: []string{"self-hosted", "laptop-box"}}, {Name: "router", Labels: []string{"self-hosted", "router"}, Router: true}},
	}
	for _, owner := range owners {
		o.Accounts = append(o.Accounts, github.NewAccount(api, owner, 7, testKey()))
	}
	c, err := New(ctx, o)
	if err != nil {
		f.Fatal(err)
	}
	f.Collector = c
}

// pass lets d go by, with every account polling when it wants to.
func (f *fixture) pass(d time.Duration) {
	f.Helper()
	end := f.time.Add(d)
	for steps := 0; ; steps++ {
		if steps > 100_000 {
			f.Fatal("the accounts never rest")
		}
		next := end.Add(time.Second)
		for _, a := range f.accounts {
			next = sooner(next, a.step(ctx))
			f.board.Report(a.source())
		}
		if next.After(end) {
			f.time = end
			for _, a := range f.accounts {
				f.board.Report(a.source())
			}
			return
		}
		f.time = later(f.time, next)
	}
}

func (f *fixture) source(owner string) jobs.Source {
	all := f.board.Now().Sources
	return all[slices.IndexFunc(all, func(s jobs.Source) bool { return s.Owner == owner })]
}

// history are the stored finished jobs by id: conclusion and repo.
func (f *fixture) history() map[int64]string {
	f.Helper()
	page, _, err := f.store.History(ctx, store.HistoryQuery{Place: func(match.Job) bool { return true }, Limit: 100_000})
	if err != nil {
		f.Fatal(err)
	}
	all := map[int64]string{}
	for _, j := range page {
		all[j.ID] = j.Conclusion
	}
	return all
}

// expect compares what runs and waits, as "id place" lists.
func (f *fixture) expect(when, running, queued string) {
	f.Helper()
	list := func(all []jobs.Placed) string {
		var out []string
		for _, p := range all {
			out = append(out, fmt.Sprintf("%d %s", p.ID, p.Place))
		}
		return strings.Join(out, ", ")
	}
	now := f.board.Now()
	if got := list(now.Running); got != running {
		f.Errorf("%s: running %q, want %q", when, got, running)
	}
	if got := list(now.Queued); got != queued {
		f.Errorf("%s: queued %q, want %q", when, got, queued)
	}
}

// count says how many of the requests' paths have part, and how many of those
// were not modified.
func count(rs []githubtest.Request, part string) (all, notModified int) {
	for _, r := range rs {
		if strings.Contains(r.Path, part) {
			all++
			if r.Code == 304 {
				notModified++
			}
		}
	}
	return all, notModified
}

var laptop = []string{"self-hosted", "laptop-box"}

func (f *fixture) queued(id int64) *githubtest.Job {
	return &githubtest.Job{ID: id, Name: "build", Labels: laptop, Status: "queued", Created: f.time}
}

func (f *fixture) run(id int64, js ...*githubtest.Job) *githubtest.Run {
	return &githubtest.Run{ID: id, Status: "in_progress", Created: f.time, Jobs: js}
}

func (f *fixture) begin(j *githubtest.Job) {
	j.Status, j.Runner, j.Group, j.Started = "in_progress", "runner-8f7ba390", "Default", f.time
}

func (f *fixture) finish(r *githubtest.Run, conclusion string) {
	for _, j := range r.Jobs {
		if j.Status != "completed" {
			f.begin(j)
			j.Status, j.Conclusion, j.Completed = "completed", conclusion, f.time
		}
	}
	r.Status, r.Conclusion, r.Updated = "completed", conclusion, f.time
}

// past is a finished run with one job, created that long ago.
func (f *fixture) past(id int64, ago time.Duration) *githubtest.Run {
	at := f.time.Add(-ago)
	return &githubtest.Run{ID: id, Status: "completed", Conclusion: "success", Created: at, Updated: at.Add(time.Minute), Jobs: []*githubtest.Job{{
		ID: id * 10, Name: "build", Labels: laptop, Runner: "runner-1", Group: "Default", Status: "completed", Conclusion: "success",
		Created: at, Started: at, Completed: at.Add(time.Minute),
	}}}
}
