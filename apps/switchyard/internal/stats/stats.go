// Package stats works out how well the machines were used in a period, and how
// the jobs that ended in it fared. DESIGN.md, "Numbers", defines the numbers.
package stats

import (
	"context"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// History is what the numbers are worked out from (internal/store).
type History interface {
	MachineTimes(ctx context.Context, from, to time.Time) (map[string]store.MachineTime, error)
	EachEnded(ctx context.Context, from time.Time, do func(store.EndedJob)) error
	Repos(ctx context.Context) ([]store.Repo, error)
}

// Query says what to work out.
type Query struct {
	From, To time.Time
	Machines []string // those that report, in the order they are shown
	Jobs     bool     // false: there are no jobs, only machines
	Places   match.Machines
}

// Report are the numbers of a period.
type Report struct {
	Total  Row   `json:"total"`
	Places []Row `json:"places"` // every machine, then the other places that had jobs
	Repos  []Row `json:"repos"`  // every repo the history knows, by name
}

// Row are the numbers of one machine or repo, or of all.
type Row struct {
	Name string `json:"name"` // a place (match.Machines.Place), or a repo
	Time *Time  `json:"time,omitempty"`
	Jobs *Jobs  `json:"jobs,omitempty"`
}

// Time is how a machine, or all of them, spent the period (store.MachineTime).
// Use is Busy of Slots. It can be above 1: a limit lowered while jobs run.
type Time struct {
	Since  *time.Time `json:"since,omitempty"` // the oldest state; nil without any
	Known  int64      `json:"known"`
	Online int64      `json:"online"`
	Busy   int64      `json:"busy"`
	Slots  int64      `json:"slots"`
}

// Read works out the numbers of a period.
func Read(ctx context.Context, h History, q Query) (Report, error) {
	r := Report{Places: []Row{}, Repos: []Row{}}
	times, err := h.MachineTimes(ctx, q.From, q.To)
	if err != nil {
		return r, err
	}
	r.Total.Time = &Time{}
	for _, name := range q.Machines {
		t := times[name]
		row := Row{Name: name, Time: &Time{Known: t.Known, Online: t.Online, Busy: t.Busy, Slots: t.Slots}}
		if !t.Since.IsZero() {
			row.Time.Since = &t.Since
		}
		r.Total.Time.add(*row.Time)
		r.Places = append(r.Places, row)
	}
	if !q.Jobs {
		return r, nil
	}
	return r, r.readJobs(ctx, h, q)
}

func (t *Time) add(o Time) {
	if o.Since != nil && (t.Since == nil || o.Since.Before(*t.Since)) {
		t.Since = o.Since
	}
	t.Known += o.Known
	t.Online += o.Online
	t.Busy += o.Busy
	t.Slots += o.Slots
}

// readJobs adds the jobs that ended in the period, each one whole. Those of a
// router are left out everywhere: they are short and would hide the rest.
func (r *Report) readJobs(ctx context.Context, h History, q Query) error {
	repos, err := h.Repos(ctx)
	if err != nil {
		return err
	}
	var total tally
	places, byRepo := map[string]*tally{}, map[int64]*tally{}
	err = h.EachEnded(ctx, q.From, func(j store.EndedJob) {
		place := q.Places.Place(j.Job)
		if q.Places.Router(place) {
			return
		}
		total.add(j)
		of(places, place).add(j)
		of(byRepo, j.RepoID).add(j)
	})
	if err != nil {
		return err
	}
	r.Total.Jobs = numbers(&total)
	for i, row := range r.Places {
		r.Places[i].Jobs = numbers(of(places, row.Name))
	}
	for _, elsewhere := range []string{match.Hosted, match.Unknown, match.Nowhere} {
		if t, found := places[elsewhere]; found {
			r.Places = append(r.Places, Row{Name: elsewhere, Jobs: numbers(t)})
		}
	}
	for _, repo := range repos {
		r.Repos = append(r.Repos, Row{Name: repo.Name, Jobs: numbers(of(byRepo, repo.ID))})
	}
	return nil
}

func of[K comparable](all map[K]*tally, key K) *tally {
	if all[key] == nil {
		all[key] = &tally{}
	}
	return all[key]
}

func numbers(t *tally) *Jobs {
	n := t.numbers()
	return &n
}
