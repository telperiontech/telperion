package collect

import (
	"context"
	"net/url"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// readHistory does one piece of the first read: the jobs of an old run, or the
// list of the runs of one more day. The newest come first, over all repos, so
// the history grows backwards. It says whether there was something to do, or
// else when to ask again (zero: when something changes).
func (a *account) readHistory(ctx context.Context, now time.Time) (worked bool, again time.Time) {
	r, t := a.oldRun(now)
	if t == nil {
		r = a.unlisted(now)
	}
	if r == nil {
		return false, time.Time{}
	}
	if ok, wait := a.pace.Allow("", 1); !ok {
		return false, now.Add(wait)
	}
	var err error
	if t != nil {
		err = a.readJobs(ctx, r, t, now)
	} else {
		err = a.listDay(ctx, r, now)
	}
	if ctx.Err() != nil || err != nil && a.failed(err) || err == nil {
		return true, time.Time{}
	}
	a.log.Warn("history not read, trying again later", "repo", r.Name, "err", err)
	if t != nil {
		a.scheduled(t, err, now)
	} else {
		r.historyAt = now.Add(maxBackoff)
	}
	return true, time.Time{}
}

// oldRun is the newest finished run that only the history needs.
func (a *account) oldRun(now time.Time) (in *repo, newest *run) {
	for _, r := range a.repos {
		for id, t := range r.runs {
			if t.urgent || now.Before(t.next) {
				continue
			}
			if t.Updated.Before(a.oldest(now)) {
				delete(r.runs, id) // too old by now
				continue
			}
			if newest == nil || t.Created.After(newest.Created) {
				in, newest = r, t
			}
		}
	}
	return in, newest
}

// unlisted is the repo whose history reaches back the least, if it is to reach
// further.
func (a *account) unlisted(now time.Time) *repo {
	var least *repo
	for _, r := range a.repos {
		if a.listedAll(r, now) || now.Before(r.historyAt) || r.fails > 0 {
			continue
		}
		if least == nil || r.nextDay(now).After(least.nextDay(now)) {
			least = r
		}
	}
	return least
}

func (a *account) listedAll(r *repo, now time.Time) bool {
	return !r.listedFrom.IsZero() && !r.listedFrom.After(a.oldest(now))
}

// nextDay is the day to list next: today, then one before the other (UTC, as
// GitHub's filter).
func (r *repo) nextDay(now time.Time) time.Time {
	if r.listedFrom.IsZero() {
		return now.UTC().Truncate(24 * time.Hour)
	}
	return r.listedFrom.AddDate(0, 0, -1)
}

// listDay looks up the runs created on one more day. A day per query, because
// a filtered list ends after maxFiltered items.
func (a *account) listDay(ctx context.Context, r *repo, now time.Time) error {
	day := r.nextDay(now)
	filter := url.Values{"created": {day.Format(time.DateOnly)}}
	first, err := a.gh.Runs(ctx, github.RunsPath(r.Name, filter, 1), false)
	if err != nil {
		return err
	}
	if first.Total > maxFiltered {
		a.log.Warn("GitHub lists only a part of a day's runs", "repo", r.Name, "day", day.Format(time.DateOnly), "runs", first.Total, "listed", maxFiltered)
	}
	runs, err := a.morePages(ctx, r, filter, first)
	if err != nil {
		return err
	}
	if err := a.observe(ctx, r, runs, now); err != nil {
		return err
	}
	if err := a.store.MarkListed(ctx, r.ID, day); err != nil {
		return err
	}
	r.listedFrom = day
	return nil
}

// historyFrom is the day back to which every repo was looked up, while that
// goes on; zero once all is read.
func (a *account) historyFrom(now time.Time) time.Time {
	var from time.Time
	for _, r := range a.repos {
		if !a.listedAll(r, now) || r.hasOld() {
			from = later(from, r.nextDay(now).AddDate(0, 0, 1))
		}
	}
	return from
}

func (r *repo) hasOld() bool {
	for _, t := range r.runs {
		if !t.urgent && t.State == store.RunUnread {
			return true
		}
	}
	return false
}
