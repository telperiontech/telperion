package collect

import (
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github/githubtest"
)

// two are an organization and a personal account with a running job each, and
// the App on a stranger's account too.
func two(t *testing.T) (f *fixture, acme, alice *githubtest.Install) {
	f = newFixture(t)
	repo := func(id int64, name string, runs ...*githubtest.Run) *githubtest.Repo {
		return &githubtest.Repo{ID: id, Name: name, Runs: runs}
	}
	first, second, foreign := f.run(5, f.queued(50)), f.run(6, f.queued(60)), f.run(7, f.queued(70))
	for _, r := range []*githubtest.Run{first, second, foreign} {
		f.begin(r.Jobs[0])
	}
	acme = f.hub.Install(42, "acme", repo(1, "acme/app", first), repo(2, "acme/lib"))
	alice = f.hub.Install(43, "alice", repo(3, "alice/site", second))
	f.hub.Install(44, "mallory", repo(4, "mallory/x", foreign))
	f.start("acme", "alice")
	f.pass(time.Minute)
	return f, acme, alice
}

func TestOnlyTheOwnersOfTheConfig(t *testing.T) {
	f, _, _ := two(t)
	f.expect("both", "50 laptop, 60 laptop", "")
	if n, _ := count(f.hub.Requests(), "mallory"); n != 0 {
		t.Errorf("%d requests for a stranger's repo", n)
	}
	f.start("alice") // acme was taken out of the config
	f.expect("one", "60 laptop", "")
}

func TestRevokedInstallation(t *testing.T) {
	f, acme, _ := two(t)
	f.hub.Do(func() { acme.Removed = true })
	f.pass(2 * time.Minute)
	f.expect("removed", "60 laptop", "")
	if s := f.source("acme"); s.Problem != "The App is not installed on acme." || s.Repos != 0 {
		t.Errorf("acme = %+v", s)
	}
	if s := f.source("alice"); s.Problem != "" || f.time.Sub(s.Read) > time.Minute {
		t.Errorf("alice = %+v", s)
	}
	f.hub.Install(52, "acme", acme.Repos...)
	f.pass(2 * time.Minute)
	f.expect("installed again", "50 laptop, 60 laptop", "")
	if s := f.source("acme"); s.Problem != "" || s.Repos != 2 {
		t.Errorf("acme = %+v", s)
	}
}

func TestSuspendedOrWithoutActions(t *testing.T) {
	f, acme, alice := two(t)
	f.hub.Do(func() { acme.Suspended = true; alice.NoActions = true })
	f.pass(11 * time.Minute)
	f.expect("no access", "", "")
	if s := f.source("acme"); !strings.Contains(s.Problem, "suspended") {
		t.Errorf("acme = %+v", s)
	}
	if s := f.source("alice"); !strings.Contains(s.Problem, "no read access to Actions") {
		t.Errorf("alice = %+v", s)
	}
	f.hub.Do(func() { acme.Suspended = false; alice.NoActions = false })
	f.pass(2 * time.Minute)
	f.expect("back", "50 laptop, 60 laptop", "")
}

func TestOneRepoFails(t *testing.T) {
	f, acme, _ := two(t)
	f.hub.Fail("acme/lib", 502)
	f.hub.Requests()
	f.pass(10 * time.Minute)
	if n, _ := count(f.hub.Requests(), "acme/lib"); n < 5 || n > 9 {
		t.Errorf("%d tries in ten minutes", n)
	}
	s := f.source("acme")
	if s.Problem != "" || len(s.Failing) != 1 || s.Failing[0].Repo != "acme/lib" || !strings.Contains(s.Failing[0].Problem, "502") {
		t.Errorf("acme = %+v", s)
	}
	f.hub.Do(func() { f.finish(acme.Repos[0].Runs[0], "success") })
	f.pass(20 * time.Second)
	f.expect("the other repo goes on", "60 laptop", "")
	f.hub.Fail("", 0)
	f.pass(3 * time.Minute)
	if s := f.source("acme"); len(s.Failing) != 0 {
		t.Errorf("acme = %+v", s)
	}
}

func TestOneRunFails(t *testing.T) {
	f, acme, _ := two(t)
	f.hub.Fail("runs/5/jobs", 500)
	other := f.run(8, f.queued(80))
	f.hub.Do(func() { acme.Repos[0].Runs = append(acme.Repos[0].Runs, other) })
	f.pass(5 * time.Minute)
	f.expect("the other run is read", "50 laptop, 60 laptop", "80 laptop")
	if s := f.source("acme"); len(s.Failing) != 1 || !strings.Contains(s.Failing[0].Problem, "500") {
		t.Errorf("acme = %+v", s)
	}
}

func TestGitHubIsDown(t *testing.T) {
	f, _, _ := two(t)
	f.hub.Fail("", 503)
	last := f.time
	f.pass(time.Minute)
	if s := f.source("acme"); s.Problem != "" {
		t.Errorf("after a minute: %+v", s)
	}
	f.pass(20 * time.Minute)
	f.expect("as last known", "50 laptop, 60 laptop", "")
	for _, owner := range []string{"acme", "alice"} {
		s := f.source(owner)
		if !strings.Contains(s.Problem, "503") || s.Read.After(last) || len(s.Failing) != 0 {
			t.Errorf("%s = %+v", owner, s)
		}
	}
	f.hub.Fail("", 0)
	f.pass(2*time.Minute + time.Second)
	if s := f.source("acme"); s.Problem != "" {
		t.Errorf("back = %+v", s)
	}
}

// The polls slow down as the budget runs low, and stop when it is gone. The
// other account has its own.
func TestLowRateLimit(t *testing.T) {
	f, acme, _ := two(t)
	reset := f.time.Add(40 * time.Minute)
	polls := func(repo string) int {
		n := 0
		for _, r := range f.hub.Requests() {
			if strings.HasSuffix(r.Path, repo+"/actions/runs?per_page=100") {
				n++
			}
		}
		return n
	}
	f.hub.Requests()
	f.pass(8 * time.Minute)
	usual := polls("acme/lib")
	f.hub.Do(func() { acme.Used, acme.Reset = 4600, reset }) // 8% left: four times slower
	f.pass(4 * time.Minute)
	polls("acme/lib")
	f.pass(8 * time.Minute)
	if slow := polls("acme/lib"); usual < 8 || slow > usual/3 {
		t.Errorf("%d polls usually, %d with a low budget", usual, slow)
	}
	f.hub.Do(func() { acme.Used = acme.Limit; acme.Repos[1].Runs = append(acme.Repos[1].Runs, f.run(9)) })
	f.pass(5 * time.Minute)
	f.hub.Requests()
	f.pass(10 * time.Minute)
	reqs := f.hub.Requests()
	if n, _ := count(reqs, "acme/"); n != 0 {
		t.Errorf("%d requests without a budget", n)
	}
	if n, _ := count(reqs, "alice/"); n == 0 {
		t.Error("the other account stopped too")
	}
	if s := f.source("acme"); s.Problem != limitProblem {
		t.Errorf("acme = %+v", s)
	}
	f.pass(reset.Sub(f.time) + 5*time.Minute)
	if s := f.source("acme"); s.Problem != "" {
		t.Errorf("after the reset: %+v", s)
	}
}

func TestSecondaryRateLimit(t *testing.T) {
	f, _, _ := two(t)
	f.hub.Fail("acme/", 403, "Retry-After: 300")
	f.pass(2 * time.Minute)
	f.hub.Requests()
	f.pass(2 * time.Minute)
	if n, _ := count(f.hub.Requests(), "acme/"); n != 0 {
		t.Errorf("%d requests before Retry-After was over", n)
	}
	f.hub.Fail("", 0)
	f.pass(3 * time.Minute)
	if s := f.source("acme"); s.Problem != "" {
		t.Errorf("acme = %+v", s)
	}
}

func TestRepoRemovedAndRenamed(t *testing.T) {
	f, acme, _ := two(t)
	f.hub.Do(func() { acme.Repos[0].Name = "acme/web"; acme.Repos = acme.Repos[:1] })
	f.pass(11 * time.Minute)
	if s := f.source("acme"); s.Repos != 1 || len(s.Failing) != 0 {
		t.Errorf("acme = %+v", s)
	}
	f.hub.Do(func() { f.finish(acme.Repos[0].Runs[0], "success") })
	f.pass(time.Minute)
	repos, err := f.store.Repos(ctx)
	if err != nil || repos[1].Name != "acme/web" {
		t.Errorf("repos = %+v, %v", repos, err)
	}
	if f.history()[50] != "success" {
		t.Error("the run of the renamed repo was not read")
	}
	f.hub.Do(func() { acme.Repos = nil })
	f.pass(11 * time.Minute)
	if s := f.source("acme"); s.Repos != 0 || s.Problem != "" || len(f.history()) != 1 {
		t.Errorf("acme = %+v, history %v", s, f.history())
	}
}
