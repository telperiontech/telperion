package store

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/libs/go-kit/sqlitex"
)

var ctx = context.Background()

// job is a finished job that ended at the given minute.
func job(id int64, repo int64, minute float64, conclusion, label string) jobs.Job {
	return jobs.Job{
		ID: id, RunID: id * 10, Attempt: 1, RepoID: repo, Workflow: "CI", Name: "build", Labels: []string{"self-hosted", label},
		Runner: "runner-1", Group: "Default", Status: jobs.Completed, Conclusion: conclusion,
		Created: at(minute - 3), Started: at(minute - 2), Completed: at(minute),
	}
}

func save(t *testing.T, s *Store, js ...jobs.Job) []jobs.Job {
	t.Helper()
	ended, err := s.SaveJobs(ctx, js)
	if err != nil {
		t.Fatal(err)
	}
	return ended
}

// A database of phase 1 (schema version 1) keeps its rows.
func TestMigrationKeepsStates(t *testing.T) {
	path := filepath.Join(t.TempDir(), "s.db")
	old, err := sqlitex.Open(ctx, path, migrations[:1], sqlitex.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, stmt := range []string{
		"INSERT INTO machine_states (machine, since, until, online, busy) VALUES ('laptop', 1760000000, 1760000600, 1, 2)",
		"INSERT INTO settings (key, value) VALUES ('admin_session_key', x'00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff')",
	} {
		if _, err := old.Exec(stmt); err != nil {
			t.Fatal(err)
		}
	}
	old.Close()
	s := open(t, path)
	if got := spans(t, s); len(got) != 1 || got[0] != [2]float64{0, 10} {
		t.Errorf("states = %v", got)
	}
	if key, err := s.Secret(ctx, "admin_session_key", 32); err != nil || key[1] != 0x11 {
		t.Errorf("session key = %x, %v", key, err)
	}
	save(t, s, job(1, 1, 5, "success", "laptop-box"))
}

func TestSaveJobs(t *testing.T) {
	s := open(t, ":memory:")
	if _, err := s.WatchRepo(ctx, 7, "acme/app"); err != nil {
		t.Fatal(err)
	}
	done := job(1, 7, 5, "failure", "laptop-box")
	running := done
	running.Status, running.Conclusion, running.Completed = jobs.Running, "", time.Time{}
	if ended := save(t, s, running); len(ended) != 0 {
		t.Errorf("a running job ended: %v", ended)
	}
	open, err := s.UnfinishedJobs(ctx)
	if err != nil || len(open) != 1 || open[0].Repo != "acme/app" || !open[0].Started.Equal(at(3)) || !open[0].Completed.IsZero() || open[0].Labels[1] != "laptop-box" {
		t.Errorf("unfinished = %+v, %v", open, err)
	}
	if ended := save(t, s, done); len(ended) != 1 {
		t.Errorf("ended = %v", ended)
	}
	if ended := save(t, s, done, running); len(ended) != 0 { // read again, and an older answer after it
		t.Errorf("ended twice: %v", ended)
	}
	if open, _ := s.UnfinishedJobs(ctx); len(open) != 0 {
		t.Errorf("a finished job is unfinished again: %v", open)
	}
}

func TestHistory_Filters(t *testing.T) {
	s := open(t, ":memory:")
	for id, name := range map[int64]string{7: "acme/app", 8: "acme/lib"} {
		if _, err := s.WatchRepo(ctx, id, name); err != nil {
			t.Fatal(err)
		}
	}
	machines := match.Machines{{Name: "laptop", Labels: []string{"self-hosted", "laptop-box"}}, {Name: "router", Labels: []string{"self-hosted", "router"}, Router: true}}
	skipped := job(5, 8, 5, "skipped", "laptop-box")
	skipped.Runner, skipped.Group = "", ""
	save(t, s, job(1, 7, 1, "success", "laptop-box"), job(2, 7, 2, "failure", "laptop-box"), job(3, 8, 3, "success", "gpu"),
		job(4, 8, 4, "success", "router"), skipped, job(6, 8, 6, "timed_out", "laptop-box"))
	is := func(place string) func(match.Job) bool {
		return func(j match.Job) bool { return machines.Place(j) == place }
	}
	for name, c := range map[string]struct {
		q     HistoryQuery
		ids   []int64
		total int
	}{
		"all but the router": {HistoryQuery{Place: func(j match.Job) bool { return !machines.Router(machines.Place(j)) }}, []int64{6, 5, 3, 2, 1}, 5},
		"everything":         {HistoryQuery{Place: func(match.Job) bool { return true }}, []int64{6, 5, 4, 3, 2, 1}, 6},
		"nothing":            {HistoryQuery{Place: is("nobody")}, nil, 0},
		"one machine":        {HistoryQuery{Place: is("laptop")}, []int64{6, 2, 1}, 3},
		"unknown machine":    {HistoryQuery{Place: is(match.Unknown)}, []int64{3}, 1},
		"repo and results":   {HistoryQuery{Place: is("laptop"), Repo: "acme/app", Conclusions: []string{"failure", "timed_out"}}, []int64{2}, 1},
		"second page":        {HistoryQuery{Place: is("laptop"), Limit: 2, Offset: 2}, []int64{1}, 3},
	} {
		if c.q.Limit == 0 {
			c.q.Limit = 100
		}
		page, total, err := s.History(ctx, c.q)
		var ids []int64
		for _, j := range page {
			ids = append(ids, j.ID)
		}
		if err != nil || total != c.total || len(ids) != len(c.ids) {
			t.Errorf("%s: %v of %d, %v; want %v of %d", name, ids, total, err, c.ids, c.total)
			continue
		}
		for i := range ids {
			if ids[i] != c.ids[i] {
				t.Errorf("%s: %v, want %v", name, ids, c.ids)
				break
			}
		}
	}
}

func TestRuns(t *testing.T) {
	s := open(t, ":memory:")
	runs := []Run{{ID: 1, RepoID: 7, Attempt: 1, Created: at(0), Updated: at(1), State: RunOpen}, {ID: 2, RepoID: 7, Attempt: 2, Created: at(0), Updated: at(1), State: RunUnread}}
	if err := s.SaveRuns(ctx, runs); err != nil {
		t.Fatal(err)
	}
	waiting := job(1, 7, 5, "", "laptop-box")
	waiting.RunID, waiting.Status = 2, jobs.Queued
	save(t, s, waiting)
	if err := s.EndRun(ctx, runs[1]); err != nil {
		t.Fatal(err)
	}
	if open, _ := s.UnfinishedJobs(ctx); len(open) != 0 {
		t.Errorf("an ended run has unfinished jobs: %v", open)
	}
	unread, err := s.UnreadRuns(ctx, 7)
	if err != nil || len(unread) != 1 || unread[0] != (Run{ID: 1, RepoID: 7, Attempt: 1, Created: at(0).UTC(), Updated: at(1).UTC()}) {
		t.Errorf("unread = %+v, %v", unread, err)
	}
	if read, err := s.ReadAttempts(ctx, []int64{1, 2, 3}); err != nil || len(read) != 1 || read[2] != 2 {
		t.Errorf("read = %v, %v", read, err)
	}
	if err := s.ForgetRepo(ctx, 7); err != nil {
		t.Fatal(err)
	}
	if unread, _ = s.UnreadRuns(ctx, 7); len(unread) != 0 {
		t.Errorf("a forgotten repo has unread runs: %v", unread)
	}
}

func TestPruneJobs(t *testing.T) {
	s := open(t, ":memory:")
	for id, name := range map[int64]string{7: "acme/app", 8: "acme/gone", 9: "acme/new"} {
		if _, err := s.WatchRepo(ctx, id, name); err != nil {
			t.Fatal(err)
		}
	}
	for id, minute := range map[int64]float64{7: 100, 8: 5} {
		if err := s.MarkRead(ctx, id, at(minute)); err != nil {
			t.Fatal(err)
		}
	}
	waiting := job(3, 7, 1, "", "laptop-box")
	waiting.Status, waiting.Completed = jobs.Queued, time.Time{}
	save(t, s, job(1, 8, 5, "success", "laptop-box"), job(2, 7, 60, "success", "laptop-box"), waiting)
	n, err := s.Prune(ctx, at(30))
	if err != nil || n.Jobs != 1 {
		t.Errorf("pruned %+v, %v; want one job", n, err)
	}
	repos, err := s.Repos(ctx)
	if err != nil || len(repos) != 2 || repos[0].Name != "acme/app" || repos[1].Name != "acme/new" {
		t.Errorf("repos = %+v, %v; want the read one and the new one", repos, err)
	}
}
