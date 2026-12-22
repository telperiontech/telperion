package collect

import (
	"fmt"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github/githubtest"
)

// What 15 repos cost in an hour: first a quiet one, then one in which a run of
// three jobs begins every two minutes and takes five. The numbers are in the
// README and the design; run with -v to see them.
func TestRequestsPerHour(t *testing.T) {
	f := newFixture(t)
	var repos []*githubtest.Repo
	for i := range int64(15) {
		repos = append(repos, &githubtest.Repo{ID: i + 1, Name: fmt.Sprintf("acme/r%d", i+1), Runs: []*githubtest.Run{f.past(100+i, time.Hour)}})
	}
	f.hub.Install(42, "acme", repos...)
	f.start("acme")
	f.pass(10 * time.Minute)

	hour := func(name string, most, mostCounted int) {
		reqs := f.hub.Requests()
		all, free := count(reqs, "")
		t.Logf("%s: %d requests, %d of them count against the limit", name, all, all-free)
		if all > most || all-free > mostCounted {
			t.Errorf("%s: %d requests, %d counted; at most %d and %d", name, all, all-free, most, mostCounted)
		}
	}
	f.hub.Requests()
	f.pass(time.Hour)
	hour("a quiet hour", 1300, 30)

	for i := range int64(30) {
		repo := repos[i%15]
		run := f.run(1000+i, f.queued(10_000+i*10), f.queued(10_001+i*10), f.queued(10_002+i*10))
		f.hub.Do(func() { repo.Runs = append(repo.Runs, run) })
		f.pass(20 * time.Second)
		f.hub.Do(func() {
			for _, j := range run.Jobs {
				f.begin(j)
			}
			if i >= 2 {
				f.finish(repos[(i-2)%15].Runs[len(repos[(i-2)%15].Runs)-1], "success")
			}
		})
		f.pass(100 * time.Second)
	}
	hour("a working hour", 2500, 400)
}
