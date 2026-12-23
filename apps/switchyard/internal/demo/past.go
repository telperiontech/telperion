package demo

import (
	"cmp"
	"context"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

// PastDays is how far the made-up history reaches back.
const PastDays = 14

// session is a time in which a machine was online.
type session struct {
	from, to time.Time
	capacity int
	slots    []time.Time // when each slot that the made-up jobs can have is free
}

// sessions are the times online before now. A session that ends now goes on.
func sessions(now time.Time) map[string][]*session {
	all := map[string][]*session{}
	online := func(name string, from, to time.Duration, capacity int) {
		s := &session{from: now.Add(-from), to: now.Add(-to), capacity: capacity}
		for range capacity - hidden[name] {
			s.slots = append(s.slots, s.from)
		}
		all[name] = append(all[name], s)
	}
	const day = 24 * time.Hour
	online("desktop", PastDays*day, 60*time.Hour, 6)
	online("desktop", 52*time.Hour, 0, 8) // came back with more slots
	for d := time.Duration(PastDays - 1); d >= 0; d-- {
		online("laptop", d*day+11*time.Hour, d*day+2*time.Hour, 4)
	}
	online("laptop", 35*time.Minute, 0, 4)
	online("build-box", 9*day, 0, 4)       // new
	online("attic", 6*day, 5*time.Hour, 2) // nothing asks for it
	online("attic", 4*time.Hour, 0, 0)     // its autoscaler does not answer
	online("old-mini", 80*time.Hour, 3*time.Hour, 2)
	return all
}

// favourites are where the made-up jobs want to go, each as often as it is listed.
var favourites = []string{"desktop", "desktop", "desktop", "desktop", "build-box", "build-box", "build-box", "laptop", "laptop", "old-mini", match.Unknown, match.Hosted}

// makePast fills the store with the jobs and the machine states before now.
// They fit each other: a machine was as busy as its jobs say.
func (d *Jobs) makePast(ctx context.Context, now time.Time) error {
	now = now.Truncate(time.Second)
	online := sessions(now)
	var past []jobs.Job
	for at := now.AddDate(0, 0, -PastDays); at.Before(now.Add(-time.Hour)); at = at.Add(time.Duration(60+d.rand.IntN(840)) * time.Second) {
		place := favourites[d.rand.IntN(len(favourites))]
		for range 1 + d.rand.IntN(5) { // the jobs of a run
			past = append(past, d.pastJob(online[place], place, at))
		}
	}
	if _, err := d.store.SaveJobs(ctx, past); err != nil {
		return err
	}
	for _, c := range changes(online, past, now) {
		if err := d.store.Record(ctx, c); err != nil {
			return err
		}
	}
	return d.store.Extend(ctx, now)
}

// pastJob is a job that was queued at the given time and is over. When its
// machine is not there, or not for long enough, it goes to GitHub.
func (d *Jobs) pastJob(online []*session, place string, at time.Time) jobs.Job {
	j := d.queue(place, at)
	if d.rand.IntN(25) == 0 {
		j.Status, j.Conclusion, j.Completed = jobs.Completed, jobs.Skipped, at
		return j
	}
	started, length := at.Add(time.Duration(3+d.rand.IntN(25))*time.Second), d.length(j).Truncate(time.Second)
	if online != nil {
		slot := freeSlot(online, started, length)
		if slot == nil {
			j.Labels = labels[match.Hosted]
		} else {
			started = later(started, *slot)
			*slot = started.Add(length)
		}
	}
	d.start(&j, started)
	d.end(&j, started.Add(length))
	return j
}

// freeSlot is the slot that is free first at the given time, if the job can
// end before its machine goes.
func freeSlot(online []*session, at time.Time, length time.Duration) *time.Time {
	i := slices.IndexFunc(online, func(s *session) bool { return !at.Before(s.from) && at.Before(s.to) && len(s.slots) > 0 })
	if i < 0 {
		return nil
	}
	slots := online[i].slots
	first := 0
	for n := range slots {
		if slots[n].Before(slots[first]) {
			first = n
		}
	}
	if later(at, slots[first]).Add(length).After(online[i].to) {
		return nil
	}
	return &slots[first]
}

func later(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

// changes are the machines' states that go with the jobs, the oldest first.
func changes(online map[string][]*session, past []jobs.Job, now time.Time) []machines.Change {
	type step struct {
		at   time.Time
		busy int
	}
	places, steps := Places(), map[string][]step{}
	for _, j := range past {
		if place := places.Place(j.Matching()); online[place] != nil {
			steps[place] = append(steps[place], step{j.Started, 1}, step{j.Completed, -1})
		}
	}
	var all []machines.Change
	for name, times := range online {
		slices.SortFunc(steps[name], func(a, b step) int { return a.at.Compare(b.at) })
		for _, s := range times {
			state := machines.State{Online: true, Power: machines.AC, Busy: hidden[name], Capacity: s.capacity}
			all = append(all, machines.Change{Machine: name, At: s.from, State: state})
			for _, x := range steps[name] {
				if x.at.Before(s.from) || x.at.After(s.to) {
					continue
				}
				state.Busy += x.busy
				all = append(all, machines.Change{Machine: name, At: x.at, State: state})
			}
			if s.to.Before(now) {
				all = append(all, machines.Change{Machine: name, At: s.to})
			}
		}
	}
	slices.SortStableFunc(all, func(a, b machines.Change) int { return cmp.Or(a.At.Compare(b.At), cmp.Compare(a.Machine, b.Machine)) })
	return all
}
