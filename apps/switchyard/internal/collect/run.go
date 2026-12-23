package collect

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

const (
	// recent is how long after a change a run counts as news: a finished one
	// is read before the history, an unfinished one without jobs that run or
	// wait for a runner is still polled often.
	recent = 10 * time.Minute
	// idleEvery is the poll of an unfinished run in which nothing happens: it
	// waits for an approval, or GitHub lost it.
	idleEvery = 5 * time.Minute
	// finalTries is how often the jobs of a finished run are read again when
	// GitHub still lists some of them as unfinished.
	finalTries = 5
)

// run is a run that is not read to its end.
type run struct {
	store.Run
	urgent  bool // read it with the repo's polls; otherwise it is history
	open    bool // a job of it runs or waits for a runner
	changed time.Time
	next    time.Time // earliest next read
	fails   int       // reads in a row
	err     error     // of the last read
	tries   int       // of the final read
	pages   int       // of its jobs
}

func (t *run) paths(repo string) []string {
	all := []string{github.RunPath(repo, t.ID)}
	for p := 1; p <= max(t.pages, 1); p++ {
		all = append(all, github.JobsPath(repo, t.ID, p))
	}
	return all
}

// observe takes runs as GitHub listed them and keeps those that have something
// to read.
func (a *account) observe(ctx context.Context, r *repo, runs []github.Run, now time.Time) error {
	ids := make([]int64, len(runs))
	for i, g := range runs {
		ids[i] = g.ID
	}
	read, err := a.store.ReadAttempts(ctx, ids)
	if err != nil {
		return err
	}
	var changed []store.Run
	for _, g := range runs {
		if attempt, done := read[g.ID]; done && attempt >= g.Attempt {
			continue
		}
		if g.Finished() && g.UpdatedAt.Before(a.oldest(now)) {
			continue
		}
		if t := r.take(g, now); t != nil {
			changed = append(changed, t.Run)
		}
	}
	if len(changed) == 0 {
		return nil
	}
	return a.store.SaveRuns(ctx, changed)
}

// take updates the run from GitHub's answer; nil if that says nothing new.
func (r *repo) take(g github.Run, now time.Time) *run {
	s := store.Run{ID: g.ID, RepoID: r.ID, Attempt: g.Attempt, Created: g.CreatedAt, Updated: g.UpdatedAt, State: store.RunOpen}
	if g.Finished() {
		s.State = store.RunUnread
	}
	t := r.runs[g.ID]
	if t != nil && (s.Attempt < t.Attempt || s.Attempt == t.Attempt && s.State == t.State) {
		return nil
	}
	if t == nil {
		t = &run{}
		r.runs[g.ID] = t
	}
	t.Run, t.changed, t.next, t.tries = s, now, time.Time{}, 0
	t.urgent = t.urgent || s.State == store.RunOpen || now.Sub(s.Updated) < recent
	return t
}

// live says whether the run may change any moment.
func (t *run) live(now time.Time) bool { return t.open || now.Sub(t.changed) < recent }

// readOpenJobs reads the jobs of the repo's unfinished and just finished runs.
// A run that cannot be read does not hold up the others.
func (a *account) readOpenJobs(ctx context.Context, r *repo, now time.Time) error {
	var due []*run
	for _, t := range r.runs {
		if t.urgent && !now.Before(t.next) {
			due = append(due, t)
		}
	}
	slices.SortFunc(due, func(x, y *run) int { return cmp.Compare(y.ID, x.ID) })
	for _, t := range due {
		err := a.refresh(ctx, r, t, now)
		if err == nil && r.runs[t.ID] != nil {
			err = a.readJobs(ctx, r, t, now)
		}
		if ctx.Err() != nil || accountWide(err, now) {
			return err
		}
		a.scheduled(t, err, now)
	}
	return r.runProblem()
}

// runProblem is why one of the runs cannot be read at the moment, if any.
func (r *repo) runProblem() error {
	for _, t := range r.runs {
		if t.urgent && t.err != nil {
			return t.err
		}
	}
	return nil
}

func accountWide(err error, now time.Time) bool {
	_, limited := github.Limited(err, now)
	return limited || github.Refused(err)
}

// scheduled sets when to read the run again, after a read that ended with err.
func (a *account) scheduled(t *run, err error, now time.Time) {
	if t.err = err; err != nil {
		t.fails++
		t.next = now.Add(backoff(t.fails))
		return
	}
	t.fails = 0
	if !t.live(now) {
		t.next = now.Add(idleEvery)
	}
}

// refresh reads the state of an unfinished run that the repo's first page of
// runs does not show.
func (a *account) refresh(ctx context.Context, r *repo, t *run, now time.Time) error {
	if r.listed[t.ID] || t.State != store.RunOpen {
		return nil
	}
	path := github.RunPath(r.Name, t.ID)
	g, err := a.gh.Run(ctx, path, true)
	switch {
	case github.NotModified(err):
		return nil
	case github.Gone(err):
		return a.forgetRun(ctx, r, t)
	case err != nil:
		return err
	}
	if err := a.observe(ctx, r, []github.Run{g}, now); err != nil {
		a.gh.Forget(path)
		return err
	}
	return nil
}

func (a *account) forgetRun(ctx context.Context, r *repo, t *run) error {
	if err := a.store.ForgetRun(ctx, t.ID); err != nil {
		return err
	}
	a.board.Drop(func(j jobs.Job) bool { return j.RunID == t.ID })
	a.gh.Forget(t.paths(r.Name)...)
	delete(r.runs, t.ID)
	return nil
}

// errUnfinished: GitHub lists unfinished jobs in a finished run.
var errUnfinished = errors.New("unfinished jobs in a finished run")

// readJobs reads the run's jobs; for a finished run that is the end of it.
func (a *account) readJobs(ctx context.Context, r *repo, t *run, now time.Time) error {
	read, err := a.jobPages(ctx, r, t)
	if github.Gone(err) {
		return a.forgetRun(ctx, r, t)
	}
	if err == nil {
		err = a.takeJobs(ctx, r, t, read, now)
	}
	if err != nil {
		a.gh.Forget(t.paths(r.Name)...) // what was answered is not all kept
	}
	if errors.Is(err, errUnfinished) {
		return nil
	}
	return err
}

// jobPages reads the pages of the run's jobs that changed; all of them for a
// finished run.
func (a *account) jobPages(ctx context.Context, r *repo, t *run) ([]jobs.Job, error) {
	var read []jobs.Job
	pages := max(t.pages, 1)
	for n := 1; n <= pages; n++ {
		page, err := a.gh.Jobs(ctx, r.Repo, github.JobsPath(r.Name, t.ID, n), t.State == store.RunOpen)
		if github.NotModified(err) {
			continue
		}
		if err != nil {
			return nil, err
		}
		pages = max((page.Total+github.PageSize-1)/github.PageSize, 1)
		read = append(read, page.Jobs...)
	}
	t.pages = pages
	return read, nil
}

func (a *account) takeJobs(ctx context.Context, r *repo, t *run, read []jobs.Job, now time.Time) error {
	finished := t.State == store.RunUnread
	again := finished && t.tries < finalTries && slices.ContainsFunc(read, t.lags)
	if finished && !again {
		t.closeLagging(read)
	}
	ended, err := a.store.SaveJobs(ctx, read)
	if err != nil {
		return err
	}
	a.board.Update(read, ended)
	if again {
		t.tries++
		return errUnfinished
	}
	if !finished {
		if len(read) > 0 {
			open := slices.ContainsFunc(read, func(j jobs.Job) bool { return j.Status == jobs.Running || j.Status == jobs.Queued })
			t.open = open || t.open && t.pages > 1 // on a page that did not change
			t.changed = now
		}
		return nil
	}
	if err := a.store.EndRun(ctx, t.Run); err != nil {
		return err
	}
	a.board.Drop(func(j jobs.Job) bool { return j.RunID == t.ID && j.Attempt <= t.Attempt })
	a.gh.Forget(t.paths(r.Name)...)
	delete(r.runs, t.ID)
	return nil
}

// lags says whether the job is unfinished in a run that is over.
func (t *run) lags(j jobs.Job) bool { return !j.Ended() && j.Attempt <= t.Attempt }

// closeLagging ends the jobs that GitHub never will.
func (t *run) closeLagging(read []jobs.Job) {
	for i, j := range read {
		if t.lags(j) {
			read[i].Status, read[i].Conclusion, read[i].Completed = jobs.Completed, jobs.Stale, t.Updated
		}
	}
}
