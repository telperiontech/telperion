package collect

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github/githubtest"
)

func TestLifeOfAJob(t *testing.T) {
	f := newFixture(t)
	repo := &githubtest.Repo{ID: 1, Name: "acme/app"}
	f.hub.Install(42, "Acme", repo) // the config says acme
	f.start("acme")
	f.pass(time.Minute)
	f.expect("before", "", "")

	run := f.run(5, f.queued(50))
	f.hub.Do(func() { repo.Runs = append(repo.Runs, run) })
	f.pass(time.Minute)
	f.expect("queued", "", "50 laptop")
	f.hub.Do(func() { f.begin(run.Jobs[0]) })
	f.pass(20 * time.Second)
	f.expect("running", "50 laptop", "")
	if j := f.board.Now().Running[0]; j.Repo != "acme/app" || j.Runner != "runner-8f7ba390" || j.Started.Sub(j.Created) != time.Minute {
		t.Errorf("job = %+v", j)
	}
	f.hub.Do(func() { f.finish(run, "failure") })
	f.pass(20 * time.Second)
	f.expect("over", "", "")
	if got := f.history(); got[50] != "failure" {
		t.Errorf("history = %v", got)
	}
	ended := f.board.Ended()
	if len(ended) != 1 {
		t.Errorf("ended = %v", ended)
	}
	// All is read: only the repo's lists are asked for, and they are free.
	f.hub.Requests()
	f.pass(10 * time.Minute)
	reqs := f.hub.Requests()
	if n, free := count(reqs, "/actions/"); n < 10 || n != free {
		t.Errorf("%d requests of a quiet repo, %d of them free: %v", n, free, reqs)
	}
	if n, _ := count(reqs, "/jobs"); n != 0 {
		t.Errorf("%d reads of finished jobs", n)
	}
}

func TestBetweenTwoPolls(t *testing.T) {
	f := newFixture(t)
	repo := &githubtest.Repo{ID: 1, Name: "acme/app"}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(time.Minute)
	run := f.run(5, f.queued(50))
	f.finish(run, "success")
	f.hub.Do(func() { repo.Runs = append(repo.Runs, run) })
	f.pass(time.Minute)
	f.expect("after", "", "")
	if got := f.history(); got[50] != "success" {
		t.Errorf("history = %v", got)
	}
}

func TestWake(t *testing.T) {
	f := newFixture(t)
	repo := &githubtest.Repo{ID: 1, Name: "acme/app"}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(10 * time.Second)
	run := f.run(5, f.queued(50))
	f.begin(run.Jobs[0])
	f.hub.Do(func() { repo.Runs = append(repo.Runs, run) })
	f.pass(time.Second)
	f.expect("before the wake", "", "")
	f.Wake()
	<-f.accounts[0].wake
	f.accounts[0].woken()
	f.pass(time.Second)
	f.expect("after the wake", "50 laptop", "")
}

// An old run is not on the first page of the newest runs. Only its failed job
// is run again; GitHub copies the other one into the new attempt.
func TestRerunOfAnOldRun(t *testing.T) {
	f := newFixture(t)
	old := f.past(5, 48*time.Hour)
	copied := *old.Jobs[0]
	copied.ID, copied.Attempt, copied.Created = 51, 2, f.time
	repo := &githubtest.Repo{ID: 1, Name: "acme/app", Runs: []*githubtest.Run{old}}
	for i := range int64(120) {
		repo.Runs = append(repo.Runs, f.past(100+i, time.Duration(i+1)*time.Minute))
	}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(10 * time.Minute)
	if got := len(f.history()); got != 121 {
		t.Fatalf("history has %d jobs, want 121", got)
	}
	again := f.queued(52)
	again.Attempt = 2
	f.begin(again)
	f.hub.Do(func() {
		old.Attempt, old.Status, old.Conclusion, old.Updated = 2, "in_progress", "", f.time
		old.Jobs = append(old.Jobs, &copied, again)
	})
	f.pass(5*time.Minute + time.Second)
	f.expect("run again", "52 laptop", "")
	f.hub.Do(func() { f.finish(old, "success") })
	f.pass(20 * time.Second)
	f.expect("over again", "", "")
	got := f.history()
	if len(got) != 122 || got[52] != "success" || got[50] != "success" {
		t.Errorf("history has %d jobs, 52: %q", len(got), got[52])
	}
	if _, counted := got[51]; counted {
		t.Error("the copy of a job counts as a job")
	}
}

func TestPages(t *testing.T) {
	f := newFixture(t)
	var repos []*githubtest.Repo
	for i := range int64(130) {
		repos = append(repos, &githubtest.Repo{ID: i + 1, Name: fmt.Sprintf("acme/r%d", i+1)})
	}
	repos = append(repos, &githubtest.Repo{ID: 999, Name: "acme/attic", Archived: true})
	f.hub.Install(42, "acme", repos...)
	f.start("acme")
	f.pass(time.Minute)
	if got := f.source("acme").Repos; got != 130 {
		t.Errorf("%d repos, want 130 without the archived one", got)
	}
	big := f.run(5)
	for i := range int64(230) {
		big.Jobs = append(big.Jobs, f.queued(1000+i))
	}
	f.hub.Do(func() { repos[129].Runs = append(repos[129].Runs, big) })
	f.pass(time.Minute)
	if got := len(f.board.Now().Queued); got != 230 {
		t.Errorf("%d queued jobs, want 230", got)
	}
	f.hub.Do(func() { f.begin(big.Jobs[215]) }) // on the last page only
	f.pass(20 * time.Second)
	if got := f.board.Now(); len(got.Running) != 1 || len(got.Queued) != 229 {
		t.Errorf("%d running, %d queued", len(got.Running), len(got.Queued))
	}
	f.hub.Do(func() { f.finish(big, "success") })
	f.pass(20 * time.Second)
	if got := len(f.history()); got != 230 {
		t.Errorf("history has %d jobs, want 230", got)
	}
}

func TestFirstReadAndRestart(t *testing.T) {
	f := newFixture(t)
	repo := &githubtest.Repo{ID: 1, Name: "acme/app"}
	var want int
	for i := range int64(1000) { // about 14 an hour over three days, and older ones
		ago := time.Duration(i) * 5 * time.Minute
		repo.Runs = append(repo.Runs, f.past(1000+i, ago))
		if ago < 72*time.Hour {
			want++
		}
	}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(30 * time.Second)
	got := len(f.history())
	if got < 500 || got > 700 {
		t.Errorf("%d jobs in the first burst", got)
	}
	// 288 runs a day were made up, so the burst ends within the third day.
	if day, today := f.source("acme").History, f.time.UTC().Truncate(24*time.Hour); day.After(today.AddDate(0, 0, -1)) || day.Before(today.AddDate(0, 0, -3)) {
		t.Errorf("the page says that the history is read at %v", day)
	}

	f.start("acme") // a restart in the middle
	f.pass(2 * time.Hour)
	if got := len(f.history()); got < want || got > want+3 {
		t.Errorf("history has %d jobs, want %d", got, want)
	}
	if day := f.source("acme").History; !day.IsZero() {
		t.Errorf("the history is still read, at %v", day)
	}

	// While the server was away for half a day, 150 runs came and went and one
	// began; the restart reads just those.
	f.hub.Requests()
	f.time = f.time.Add(12 * time.Hour)
	for i := range int64(150) {
		repo.Runs = append(repo.Runs, f.past(5000+i, time.Duration(i+1)*time.Minute*4))
	}
	began := f.run(6000, f.queued(60))
	repo.Runs = append(repo.Runs, began)
	before := len(f.history())
	f.start("acme")
	f.pass(10 * time.Minute)
	if got := len(f.history()) - before; got != 150 {
		t.Errorf("%d jobs from the time away, want 150", got)
	}
	f.expect("after the time away", "", "60 laptop")
	if n, _ := count(f.hub.Requests(), "/jobs"); n > 150+45 {
		t.Errorf("%d reads of jobs, more than the new runs need", n)
	}
}

// A job was running when the server stopped; when it is back the run is over
// and no longer on the first page.
func TestEndedWhileAway(t *testing.T) {
	f := newFixture(t)
	run := f.run(5, f.queued(50))
	f.begin(run.Jobs[0])
	gone := f.run(6, f.queued(60))
	repo := &githubtest.Repo{ID: 1, Name: "acme/app", Runs: []*githubtest.Run{run, gone}}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(time.Minute)
	f.expect("before", "50 laptop", "60 laptop")
	f.finish(run, "success")
	f.time = f.time.Add(3 * time.Hour)
	repo.Runs = []*githubtest.Run{run} // the other one was deleted
	for i := range int64(110) {
		repo.Runs = append(repo.Runs, f.past(100+i, time.Duration(i+1)*time.Minute))
	}
	f.start("acme")
	f.expect("at the start", "50 laptop", "60 laptop") // as last known
	f.pass(time.Minute)
	f.expect("after", "", "")
	if got := f.history(); got[50] != "success" {
		t.Errorf("job 50 = %q", got[50])
	}
}

// GitHub sometimes never finishes a job of a run that is over.
func TestJobThatNeverEnds(t *testing.T) {
	f := newFixture(t)
	run := f.run(5, f.queued(50))
	repo := &githubtest.Repo{ID: 1, Name: "acme/app", Runs: []*githubtest.Run{run}}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(time.Minute)
	f.hub.Do(func() { run.Status, run.Conclusion, run.Updated = "completed", "cancelled", f.time })
	f.pass(30 * time.Second)
	f.expect("GitHub may still be catching up", "", "50 laptop")
	f.pass(2 * time.Minute)
	f.expect("given up", "", "")
	if got := f.history(); got[50] != "stale" {
		t.Errorf("job 50 = %q", got[50])
	}
}

// A run without anything to do is asked for less and less.
func TestRunThatWaitsForDays(t *testing.T) {
	f := newFixture(t)
	run := f.run(5)
	run.Status = "waiting"
	repo := &githubtest.Repo{ID: 1, Name: "acme/app", Runs: []*githubtest.Run{run}}
	f.hub.Install(42, "acme", repo)
	f.start("acme")
	f.pass(15 * time.Minute)
	f.hub.Requests()
	f.pass(time.Hour)
	reqs := f.hub.Requests()
	if n, _ := count(reqs, "/jobs"); n > 13 {
		t.Errorf("%d reads of its jobs in an hour", n)
	}
	if n, _ := count(reqs, "runs?per_page=100"); n > 60+24+1 { // the searches included
		t.Errorf("%d polls of the repo in an hour", n)
	}
	for _, r := range reqs {
		if strings.Contains(r.Path, "/actions/") && r.Code != 304 {
			t.Errorf("%s = %d, want 304", r.Path, r.Code)
		}
	}
}
