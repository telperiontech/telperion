package collect

import (
	"cmp"
	"context"
	"net/url"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// repo is a watched repo and what is still to be read of it.
type repo struct {
	github.Repo
	next     time.Time // of its poll
	searchAt time.Time // of the next search for old runs that were run again
	covered  time.Time // every run created before this was seen, or belongs to the history
	saved    time.Time // covered as stored
	listed   map[int64]bool
	runs     map[int64]*run // that are not read to their end

	fails     int       // polls in a row
	problem   string    // "" after a poll without any failure
	failingAt time.Time // since when it has one

	listedFrom time.Time // the oldest day looked up for the history
	historyAt  time.Time // earliest next try after a failed one
}

// loadRepo starts, or after a rename restarts, the watch over a repo where the
// store left off.
func (a *account) loadRepo(ctx context.Context, f github.Repo) (*repo, error) {
	saved, err := a.store.WatchRepo(ctx, f.ID, f.Name)
	if err != nil {
		return nil, err
	}
	unread, err := a.store.UnreadRuns(ctx, f.ID)
	if err != nil {
		return nil, err
	}
	r := &repo{Repo: f, covered: saved.Read, saved: saved.Read, listedFrom: saved.ListedFrom, runs: map[int64]*run{}}
	for _, u := range unread {
		r.runs[u.ID] = &run{Run: u, urgent: u.State == store.RunOpen, changed: a.now()}
	}
	a.gh.Forget(r.paths()...)
	return r, nil
}

// paths are the conditional requests of the repo.
func (r *repo) paths() []string {
	all := []string{github.RunsPath(r.Name, nil, 1)}
	for _, s := range searches {
		all = append(all, github.RunsPath(r.Name, s, 1))
	}
	for _, t := range r.runs {
		all = append(all, t.paths(r.Name)...)
	}
	return all
}

// searches find unfinished runs that are too old for the first page.
var searches = []url.Values{{"status": {"queued"}}, {"status": {string(jobs.Running)}}}

// poll reads what is new in a repo and sets its next turn.
func (a *account) poll(ctx context.Context, r *repo, factor float64) {
	start := a.now()
	err := a.readRuns(ctx, r, start)
	if err == nil {
		r.covered = start
		err = a.markRead(ctx, r)
	}
	if ctx.Err() != nil || err != nil && a.failed(err) {
		return // still due, once the account goes on
	}
	if err != nil {
		r.fails++
		r.next = start.Add(backoff(r.fails))
		a.problem = err.Error()
		a.note(r, err)
		return
	}
	a.read, a.problem, a.fails, r.fails = start, "", 0, 0
	if err = a.readOpenJobs(ctx, r, start); ctx.Err() != nil || err != nil && a.failed(err) {
		return
	}
	a.note(r, err)
	every := quietEvery
	if r.busy(start) {
		every = busyEvery
	}
	r.next = start.Add(time.Duration(float64(every) * factor))
}

// note keeps the repo's problem, or that it has none, and logs the change.
func (a *account) note(r *repo, err error) {
	switch {
	case err == nil:
		if r.problem != "" {
			a.log.Info("repo is read again", "repo", r.Name)
		}
		r.problem = ""
	default:
		if r.problem == "" {
			r.failingAt = a.now()
			a.log.Warn("repo not read", "repo", r.Name, "err", err)
		}
		r.problem = err.Error()
	}
}

// failing are the repos that have had a problem for a while.
func (a *account) failing(now time.Time) []jobs.FailingRepo {
	var all []jobs.FailingRepo
	for _, r := range a.repos {
		if r.problem != "" && now.Sub(r.failingAt) > staleAfter {
			all = append(all, jobs.FailingRepo{Repo: r.Name, Problem: r.problem})
		}
	}
	slices.SortFunc(all, func(x, y jobs.FailingRepo) int { return cmp.Compare(x.Repo, y.Repo) })
	return all
}

// markRead stores how far the repo was read, at most once a minute.
func (a *account) markRead(ctx context.Context, r *repo) error {
	if r.covered.Sub(r.saved) < time.Minute {
		return nil
	}
	if err := a.store.MarkRead(ctx, r.ID, r.covered); err != nil {
		return err
	}
	r.saved = r.covered
	return nil
}

// readRuns looks for new runs and new states of known ones.
func (a *account) readRuns(ctx context.Context, r *repo, now time.Time) error {
	first := github.RunsPath(r.Name, nil, 1)
	page, err := a.gh.Runs(ctx, first, true)
	if err != nil && !github.NotModified(err) {
		return err
	}
	if err == nil {
		if err := a.takeNewest(ctx, r, page.Runs, now); err != nil {
			a.gh.Forget(first)
			return err
		}
	}
	if now.Before(r.searchAt) {
		return nil
	}
	for _, s := range searches {
		if err := a.search(ctx, r, s, now); err != nil {
			return err
		}
	}
	r.searchAt = now.Add(searchEvery)
	return nil
}

// takeNewest takes the first page of runs, and the next ones as long as they
// may hold runs from after the last poll: after a while without the server, or
// more than a page of new runs at once.
func (a *account) takeNewest(ctx context.Context, r *repo, runs []github.Run, now time.Time) error {
	listed := map[int64]bool{}
	for _, g := range runs {
		listed[g.ID] = true
	}
	since := later(r.covered.Add(-time.Minute), a.oldest(now))
	last := runs
	for n := 2; !r.covered.IsZero() && len(last) == github.PageSize && last[len(last)-1].CreatedAt.After(since); n++ {
		page, err := a.gh.Runs(ctx, github.RunsPath(r.Name, nil, n), false)
		if err != nil {
			return err
		}
		last = page.Runs
		runs = append(runs, last...)
	}
	if err := a.observe(ctx, r, runs, now); err != nil {
		return err
	}
	r.listed = listed
	return nil
}

func (a *account) search(ctx context.Context, r *repo, filter url.Values, now time.Time) error {
	first := github.RunsPath(r.Name, filter, 1)
	page, err := a.gh.Runs(ctx, first, true)
	if github.NotModified(err) {
		return nil
	}
	if err != nil {
		return err
	}
	runs, err := a.morePages(ctx, r, filter, page)
	if err == nil {
		err = a.observe(ctx, r, runs, now)
	}
	if err != nil {
		a.gh.Forget(first)
	}
	return err
}

// maxFiltered is how many items of a filtered list GitHub gives at most.
const maxFiltered = 1000

// morePages reads the rest of a filtered list whose first page is given.
func (a *account) morePages(ctx context.Context, r *repo, filter url.Values, first github.RunPage) ([]github.Run, error) {
	all := first.Runs
	for n := 2; (n-1)*github.PageSize < min(first.Total, maxFiltered); n++ {
		page, err := a.gh.Runs(ctx, github.RunsPath(r.Name, filter, n), false)
		if err != nil {
			return nil, err
		}
		all = append(all, page.Runs...)
	}
	return all, nil
}

// oldest is the time before which nothing is kept.
func (a *account) oldest(now time.Time) time.Time { return now.AddDate(0, 0, -a.days) }

// busy says whether something in the repo is about to change.
func (r *repo) busy(now time.Time) bool {
	for _, t := range r.runs {
		if t.urgent && t.live(now) {
			return true
		}
	}
	return false
}
