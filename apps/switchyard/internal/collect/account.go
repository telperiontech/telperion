package collect

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/ratelimit"
)

// The poll schedule. Intervals stretch as the rate-limit budget runs low.
const (
	quietEvery    = time.Minute      // the newest runs of a repo
	busyEvery     = 15 * time.Second // the same, and the jobs of its runs, while some are unfinished
	searchEvery   = 5 * time.Minute  // old runs that were run again
	discoverEvery = 10 * time.Minute // the installed repos
	accessEvery   = time.Minute      // the same, while the App has no access

	wakeGap    = 5 * time.Second  // a repo polled this recently is not woken
	staleAfter = 2 * time.Minute  // failures shorter than this are not shown
	maxBackoff = 2 * time.Minute  // so that all is well soon after an outage
	maxSleep   = 30 * time.Second // between two looks at whether data became stale
)

// The history is read with at most historyBurst requests at once and
// historyRate a second after that: about half of GitHub's 5,000 an hour, so
// the live polls never feel it.
const (
	historyRate  = 0.5
	historyBurst = 600
)

// account polls one GitHub account. All of it belongs to one goroutine.
type account struct {
	gh    *github.Account
	store *store.Store
	board *jobs.Board
	log   *slog.Logger
	now   func() time.Time
	days  int
	wake  chan struct{}
	pace  *ratelimit.Limiter // of the history

	known      map[int64]struct{} // repos with rows in the store that this account answers for
	repos      map[int64]*repo
	discoverAt time.Time
	pausedTill time.Time
	fails      int       // discoveries or tokens in a row
	read       time.Time // last successful poll
	noAccess   string    // why GitHub gives this App nothing
	problem    string    // the last failure of the whole account
}

func newAccount(o Options, gh *github.Account) *account {
	return &account{
		gh: gh, store: o.Store, log: o.Log.With("owner", gh.Owner), now: o.Now, days: o.HistoryDays,
		wake: make(chan struct{}, 1), pace: &ratelimit.Limiter{Rate: historyRate, Burst: historyBurst, Now: o.Now},
		known: map[int64]struct{}{}, repos: map[int64]*repo{},
	}
}

func (a *account) run(ctx context.Context) {
	for ctx.Err() == nil {
		next := a.step(ctx)
		a.board.Report(a.source())
		t := time.NewTimer(min(next.Sub(a.now()), maxSleep))
		select {
		case <-ctx.Done():
		case <-a.wake:
			a.woken()
		case <-t.C:
		}
		t.Stop()
	}
}

// step does the most urgent piece of work, if any is due, and says when to
// come back: at once after work.
func (a *account) step(ctx context.Context) time.Time {
	now := a.now()
	if now.Before(a.pausedTill) {
		return a.pausedTill
	}
	factor, notBefore := a.gh.Budget(now)
	if !notBefore.IsZero() {
		a.pause(notBefore.Add(time.Second), limitProblem)
		return a.pausedTill
	}
	if !now.Before(a.discoverAt) {
		a.discover(ctx)
		return now
	}
	if r := a.due(now); r != nil {
		a.poll(ctx, r, factor)
		return now
	}
	next := a.discoverAt
	if factor == 1 {
		worked, again := a.readHistory(ctx, now)
		if worked {
			return now
		}
		next = sooner(next, again)
	}
	for _, r := range a.repos {
		next = sooner(next, r.next)
	}
	return next
}

// woken makes the repos due, unless the budget is low.
func (a *account) woken() {
	now := a.now()
	if factor, _ := a.gh.Budget(now); factor > 1 {
		return
	}
	for _, r := range a.repos {
		if r.fails == 0 && now.Sub(r.covered) >= wakeGap {
			r.next = now
		}
	}
}

// due is the repo that has waited longest for its poll.
func (a *account) due(now time.Time) *repo {
	var first *repo
	for _, r := range a.repos {
		if !now.Before(r.next) && (first == nil || r.next.Before(first.next)) {
			first = r
		}
	}
	return first
}

const limitProblem = "GitHub's rate limit is used up."

func (a *account) pause(until time.Time, problem string) {
	a.pausedTill, a.problem = until, problem
	a.log.Warn("GitHub polls paused", "until", until.UTC().Format(time.RFC3339), "reason", problem)
}

// failed handles an error that concerns the whole account, and says whether it
// was one. Others belong to the repo they came from.
func (a *account) failed(err error) bool {
	now := a.now()
	if until, limited := github.Limited(err, now); limited {
		a.pause(until, limitProblem)
		return true
	}
	if github.Refused(err) {
		// The installation was removed or suspended, or the token ran out:
		// look again, with a new one.
		a.gh.Reset()
		a.fails++
		a.discoverAt = now
		a.pause(now.Add(backoff(a.fails)), err.Error())
		return true
	}
	return false
}

// discover reads which repos the App is installed on.
func (a *account) discover(ctx context.Context) {
	found, err := a.gh.Repos(ctx)
	now := a.now()
	switch {
	case ctx.Err() != nil:
		return
	case errors.Is(err, github.ErrNoAccess):
		if a.noAccess != err.Error() {
			a.log.Warn("no repos to watch", "reason", err)
		}
		a.noAccess, a.discoverAt = err.Error(), now.Add(accessEvery)
		if err := a.watch(ctx, nil); err != nil {
			a.log.Error("repos not updated", "err", err)
		}
		return
	case err == nil:
		err = a.watch(ctx, found)
	}
	if err != nil {
		a.discoverAt = now.Add(backoff(a.fails + 1))
		if !a.failed(err) {
			a.fails++
			a.problem = err.Error()
			a.log.Warn("installed repos not read", "err", err)
		}
		return
	}
	a.noAccess, a.discoverAt = "", now.Add(discoverEvery)
	if len(found) == 0 { // no poll will say so
		a.read, a.problem, a.fails = now, "", 0
	}
}

// watch makes found the watched repos.
func (a *account) watch(ctx context.Context, found []github.Repo) error {
	wanted := map[int64]struct{}{}
	for _, f := range found {
		wanted[f.ID] = struct{}{}
		if r := a.repos[f.ID]; r != nil && r.Name == f.Name {
			continue
		}
		if old := a.repos[f.ID]; old != nil { // renamed
			a.gh.Forget(old.paths()...)
		}
		r, err := a.loadRepo(ctx, f)
		if err != nil {
			return err
		}
		a.repos[f.ID], a.known[f.ID] = r, struct{}{}
	}
	for id := range a.known {
		if _, still := wanted[id]; still {
			continue
		}
		if err := a.store.ForgetRepo(ctx, id); err != nil {
			return err
		}
		a.board.Drop(func(j jobs.Job) bool { return j.RepoID == id })
		if r := a.repos[id]; r != nil {
			a.gh.Forget(r.paths()...)
			a.log.Info("repo no longer watched", "repo", r.Name)
		}
		delete(a.repos, id)
		delete(a.known, id)
	}
	return nil
}

// source is the account's state as the board shows it.
func (a *account) source() jobs.Source {
	now := a.now()
	s := jobs.Source{Owner: a.gh.Owner, Repos: len(a.repos), Read: a.read, Problem: a.noAccess, History: a.historyFrom(now)}
	if s.Problem == "" && now.Sub(a.read) > staleAfter {
		s.Problem = a.problem // "" shortly after the start, before anything failed
	}
	if s.Problem == "" {
		s.Failing = a.failing(now)
	}
	return s
}

// backoff is the wait after n failures in a row: 15 s, doubling up to maxBackoff.
func backoff(n int) time.Duration {
	return min(busyEvery<<min(max(n, 1)-1, 10), maxBackoff)
}

func sooner(a, b time.Time) time.Time {
	if b.IsZero() || a.Before(b) {
		return a
	}
	return b
}
