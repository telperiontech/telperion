package stats

import (
	"context"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

var (
	ctx = context.Background()
	// The period of every test: a day.
	from = time.Unix(1_760_000_000, 0)
	to   = from.Add(24 * time.Hour)
)

// hour is a time in the period, counted from its start.
func hour(h float64) time.Time { return from.Add(time.Duration(h * float64(time.Hour))) }

const hours = 3600

func open(t *testing.T, path string) *store.Store {
	t.Helper()
	s, err := store.Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

// state is what a machine is from the given hour on.
func state(t *testing.T, s *store.Store, machine string, at float64, online bool, busy, capacity int) {
	t.Helper()
	if err := s.Record(ctx, machines.Change{Machine: machine, At: hour(at), State: machines.State{Online: online, Busy: busy, Capacity: capacity}}); err != nil {
		t.Fatal(err)
	}
}

func read(t *testing.T, s *store.Store, names ...string) Report {
	t.Helper()
	r, err := Read(ctx, s, Query{From: from, To: to, Machines: names, Jobs: true, Places: match.Machines{
		{Name: "laptop", Labels: []string{"self-hosted", "laptop-box"}},
		{Name: "desktop", Labels: []string{"self-hosted", "desktop-box"}},
		{Name: "router", Labels: []string{"self-hosted", "router"}, Router: true},
	}})
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func TestUse(t *testing.T) {
	type change struct {
		at             float64
		online         bool
		busy, capacity int
	}
	for name, c := range map[string]struct {
		changes []change
		want    Time // without Since
	}{
		"a state that crosses the start counts with its part inside, and the current one until now": {
			[]change{{-5, true, 2, 4}, {6, true, 1, 4}},
			Time{Known: 24 * hours, Online: 24 * hours, Busy: (6*2 + 18*1) * hours, Slots: 24 * 4 * hours},
		},
		"only the current state, from before the start": {
			[]change{{-50, true, 3, 4}},
			Time{Known: 24 * hours, Online: 24 * hours, Busy: 24 * 3 * hours, Slots: 24 * 4 * hours},
		},
		"a state that ended before the start is not in it": {
			[]change{{-5, true, 4, 4}, {-1, true, 0, 4}},
			Time{Known: 24 * hours, Online: 24 * hours, Slots: 24 * 4 * hours},
		},
		"a changed capacity counts from its change on": {
			[]change{{0, true, 2, 4}, {12, true, 2, 8}},
			Time{Known: 24 * hours, Online: 24 * hours, Busy: 24 * 2 * hours, Slots: (12*4 + 12*8) * hours},
		},
		"offline time is known, but not available": {
			[]change{{0, true, 1, 2}, {10, false, 0, 0}, {20, true, 1, 2}},
			Time{Known: 24 * hours, Online: 14 * hours, Busy: 14 * hours, Slots: 28 * hours},
		},
		"slots of a machine that is not online do not count, whatever the row says": {
			[]change{{0, false, 3, 8}},
			Time{Known: 24 * hours},
		},
		"no slots: online, and nothing available": {
			[]change{{0, true, 0, 0}},
			Time{Known: 24 * hours, Online: 24 * hours},
		},
		"more busy than slots is above 100%": {
			[]change{{0, true, 3, 2}},
			Time{Known: 24 * hours, Online: 24 * hours, Busy: 72 * hours, Slots: 48 * hours},
		},
		"a history younger than the period": {
			[]change{{20, true, 1, 2}},
			Time{Known: 4 * hours, Online: 4 * hours, Busy: 4 * hours, Slots: 8 * hours},
		},
	} {
		t.Run(name, func(t *testing.T) {
			s := open(t, ":memory:")
			for _, x := range c.changes {
				state(t, s, "laptop", x.at, x.online, x.busy, x.capacity)
			}
			since := hour(c.changes[0].at).UTC()
			c.want.Since = &since
			r := read(t, s, "laptop")
			if !reflect.DeepEqual(*r.Places[0].Time, c.want) || !reflect.DeepEqual(*r.Total.Time, c.want) {
				t.Errorf("time = %+v, total %+v; want %+v", *r.Places[0].Time, *r.Total.Time, c.want)
			}
		})
	}
}

// While the server was down nobody knows what a machine did: the time counts
// neither as available nor as idle.
func TestUseLeavesOutTheServersDownTime(t *testing.T) {
	path := filepath.Join(t.TempDir(), "s.db")
	s := open(t, path)
	state(t, s, "laptop", 0, true, 2, 4)
	if err := s.Extend(ctx, hour(6)); err != nil {
		t.Fatal(err)
	}
	s.Close()

	s = open(t, path)
	if got := *read(t, s, "laptop").Total.Time; got.Known != 6*hours || got.Slots != 24*hours {
		t.Errorf("a state of an earlier process goes on: %+v", got)
	}
	state(t, s, "laptop", 16, true, 1, 4)
	got := *read(t, s, "laptop").Total.Time
	since := hour(0).UTC()
	if want := (Time{Since: &since, Known: 14 * hours, Online: 14 * hours, Busy: (6*2 + 8*1) * hours, Slots: 14 * 4 * hours}); !reflect.DeepEqual(got, want) {
		t.Errorf("time = %+v, want %+v", got, want)
	}
}

func TestUseOfSeveralMachines(t *testing.T) {
	s := open(t, ":memory:")
	state(t, s, "laptop", 0, true, 1, 2)
	state(t, s, "desktop", 12, true, 8, 8)
	state(t, s, "removed", 0, true, 5, 5) // no longer in the config
	r := read(t, s, "laptop", "desktop", "attic")
	if len(r.Places) != 3 || r.Places[2].Name != "attic" || *r.Places[2].Time != (Time{}) || r.Places[2].Jobs.Finished != 0 {
		t.Errorf("places = %+v; want a row for a machine that never reported", r.Places)
	}
	if got := *r.Total.Time; !got.Since.Equal(from) || got.Busy != (24+12*8)*hours || got.Slots != (48+12*8)*hours {
		t.Errorf("total = %+v", got)
	}
}

// made is a finished job of the repo that waited and ran for the given seconds.
func made(id, repo int64, conclusion string, wait, ran int, end time.Time, labels ...string) jobs.Job {
	started := end.Add(-time.Duration(ran) * time.Second)
	return jobs.Job{
		ID: id, RunID: id, RepoID: repo, Labels: labels, Runner: "r", Group: "Default", Status: jobs.Completed, Conclusion: conclusion,
		Created: started.Add(-time.Duration(wait) * time.Second), Started: started, Completed: end,
	}
}

func TestJobs(t *testing.T) {
	s := open(t, ":memory:")
	for id, name := range map[int64]string{1: "acme/app", 2: "acme/site", 3: "acme/quiet"} {
		if _, err := s.WatchRepo(ctx, id, name); err != nil {
			t.Fatal(err)
		}
	}
	laptop, hosted := []string{"self-hosted", "laptop-box"}, []string{"ubuntu-latest"}
	onGitHub := made(5, 2, "success", 5, 60, hour(5), hosted...)
	onGitHub.Group = "GitHub Actions"
	skipped := jobs.Job{ID: 7, RepoID: 2, Labels: hosted, Status: jobs.Completed, Conclusion: jobs.Skipped, Created: hour(6), Completed: hour(6)}
	running := made(8, 1, "", 5, 60, hour(7), laptop...)
	running.Status = jobs.Running
	if _, err := s.SaveJobs(ctx, []jobs.Job{
		made(1, 1, "success", 10, 7200, hour(1), laptop...), // began an hour before the period
		made(2, 1, jobs.Failure, 30, 100, hour(2), laptop...),
		made(3, 1, jobs.TimedOut, 20, 300, hour(3), laptop...),
		made(4, 1, jobs.Cancelled, 40, 200, hour(4), laptop...),
		onGitHub,
		made(6, 2, "success", 600, 60, hour(5), "self-hosted", "gpu"),
		skipped,
		running,
		made(9, 1, "success", 1, 5, hour(8), "self-hosted", "router"),
		made(10, 1, jobs.Failure, 1, 5, hour(-0.001), laptop...), // ended before it
		made(11, 2, "success", 7, 1, from, laptop...),            // at its very start
		made(12, 2, "success", -3, 1, hour(9), laptop...),        // GitHub's times out of order
	}); err != nil {
		t.Fatal(err)
	}
	r := read(t, s, "laptop", "desktop")
	want := map[string]Jobs{
		"laptop":      {Finished: 6, Seconds: 7802, Wait: &Spread{15, 40}, Duration: &Spread{150, 7200}, Failed: 2, Judged: 5},
		"desktop":     {},
		match.Hosted:  {Finished: 1, Seconds: 60, Wait: &Spread{5, 5}, Duration: &Spread{60, 60}, Judged: 1},
		match.Unknown: {Finished: 1, Seconds: 60, Wait: &Spread{600, 600}, Duration: &Spread{60, 60}, Judged: 1},
		match.Nowhere: {Finished: 1},
		"acme/app":    {Finished: 4, Seconds: 7800, Wait: &Spread{25, 40}, Duration: &Spread{250, 7200}, Failed: 2, Judged: 3},
		"acme/site":   {Finished: 5, Seconds: 122, Wait: &Spread{6, 600}, Duration: &Spread{30, 60}, Judged: 4},
		"acme/quiet":  {},
	}
	rows := append(r.Places, r.Repos...)
	if len(rows) != len(want) {
		t.Errorf("%d rows, want %d", len(rows), len(want))
	}
	for _, row := range rows {
		if !reflect.DeepEqual(*row.Jobs, want[row.Name]) {
			t.Errorf("%q = %+v, want %+v", row.Name, *row.Jobs, want[row.Name])
		}
	}
	if got := *r.Total.Jobs; got.Finished != 9 || got.Failed != 2 || got.Judged != 7 || got.Seconds != 7922 {
		t.Errorf("total = %+v", got)
	}
}

func TestSpread(t *testing.T) {
	to := func(n int32) (all []int32) {
		for i := n; i > 0; i-- {
			all = append(all, i)
		}
		return all
	}
	for n, want := range map[int32]Spread{1: {1, 1}, 2: {1, 2}, 3: {2, 3}, 19: {10, 19}, 20: {10, 20}, 100: {50, 96}} {
		if got := spread(to(n)); *got != want {
			t.Errorf("1 to %d: %+v, want %+v", n, *got, want)
		}
	}
	if spread(nil) != nil {
		t.Error("no times have a spread")
	}
}

func TestEmptyDatabase(t *testing.T) {
	r := read(t, open(t, ":memory:"))
	if len(r.Places) != 0 || len(r.Repos) != 0 || *r.Total.Time != (Time{}) || *r.Total.Jobs != (Jobs{}) {
		t.Errorf("report = %+v", r)
	}
	alone, err := Read(ctx, open(t, ":memory:"), Query{From: from, To: to, Machines: []string{"laptop"}})
	if err != nil || alone.Total.Jobs != nil || alone.Places[0].Jobs != nil || len(alone.Repos) != 0 {
		t.Errorf("without GitHub: %+v, %v", alone, err)
	}
}
