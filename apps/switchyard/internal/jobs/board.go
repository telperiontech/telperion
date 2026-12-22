package jobs

import (
	"cmp"
	"slices"
	"sync"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/notify"
)

// Source is how reading one GitHub account goes.
type Source struct {
	Owner string
	Repos int // watched
	// Read is the last time GitHub answered; zero when it never did.
	Read time.Time
	// Problem says why nothing can be read at the moment; "" while it can.
	Problem string
	// Failing are the repos that cannot be read although others can.
	Failing []FailingRepo
	// History is the day back to which old runs were looked up, while that
	// still goes on; zero once it is done.
	History time.Time
}

// FailingRepo is a repo that cannot be read, and why.
type FailingRepo struct{ Repo, Problem string }

func (s Source) equal(o Source) bool {
	return s.Owner == o.Owner && s.Repos == o.Repos && s.Problem == o.Problem &&
		s.History.Equal(o.History) && slices.Equal(s.Failing, o.Failing) &&
		// Read moves on with every poll. Readers hear of it once a minute, and
		// at once when a problem comes or goes.
		s.Read.Truncate(time.Minute).Equal(o.Read.Truncate(time.Minute))
}

// Board holds the unfinished jobs in memory, so neither the live page nor the
// metrics wait for the database. Safe for concurrent use.
type Board struct {
	machines match.Machines
	started  time.Time
	hub      notify.Hub

	mu       sync.RWMutex
	open     map[int64]Job
	sources  []Source
	ended    map[Outcome]int
	finished int
}

// Outcome is how a job ended and where it ran.
type Outcome struct{ Place, Conclusion string }

// NewBoard returns a board of the accounts and the jobs that were unfinished
// when the server last ran.
func NewBoard(machines match.Machines, sources []Source, open []Job, now time.Time) *Board {
	b := &Board{machines: machines, started: now, open: map[int64]Job{}, sources: slices.Clone(sources), ended: map[Outcome]int{}}
	for _, j := range open {
		b.open[j.ID] = j
	}
	return b
}

// Machines are the declared machines.
func (b *Board) Machines() match.Machines { return b.machines }

// Update takes newly read jobs. ended are those of them that were not known to
// be over before.
func (b *Board) Update(read, ended []Job) {
	b.mu.Lock()
	defer b.mu.Unlock()
	changed := len(ended) > 0
	for _, j := range read {
		before, known := b.open[j.ID]
		if j.Ended() {
			delete(b.open, j.ID)
			changed = changed || known
			continue
		}
		changed = changed || !known || !before.equal(j)
		b.open[j.ID] = j
	}
	b.finished += len(ended)
	for _, j := range ended {
		// Old runs that are read for the history are no news.
		if place := b.machines.Place(j.Matching()); !j.Completed.Before(b.started) && place != match.Nowhere {
			b.ended[Outcome{Place: place, Conclusion: j.Conclusion}]++
		}
	}
	if changed {
		b.hub.Notify()
	}
}

// Drop removes unfinished jobs that will not be read again.
func (b *Board) Drop(gone func(Job) bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	before := len(b.open)
	for id, j := range b.open {
		if gone(j) {
			delete(b.open, id)
		}
	}
	if len(b.open) != before {
		b.hub.Notify()
	}
}

// Report takes the state of one account.
func (b *Board) Report(s Source) {
	b.mu.Lock()
	defer b.mu.Unlock()
	i := slices.IndexFunc(b.sources, func(o Source) bool { return o.Owner == s.Owner })
	if i < 0 {
		return
	}
	changed := !b.sources[i].equal(s)
	b.sources[i] = s
	if changed {
		b.hub.Notify()
	}
}

// Now is the board at one moment.
type Now struct {
	Sources []Source
	Running []Placed // the longest first
	Queued  []Placed // the longest wait first
	// Finished counts the jobs that ended since the start, so a reader sees
	// that the history has more.
	Finished int
}

// Now reads the board.
func (b *Board) Now() Now {
	b.mu.RLock()
	defer b.mu.RUnlock()
	n := Now{Sources: slices.Clone(b.sources), Finished: b.finished}
	for _, j := range b.open {
		p := Placed{Job: j, Place: b.machines.Place(j.Matching())}
		switch j.Status {
		case Running:
			n.Running = append(n.Running, p)
		case Queued:
			n.Queued = append(n.Queued, p)
		}
	}
	slices.SortFunc(n.Running, func(x, y Placed) int { return cmp.Or(x.Started.Compare(y.Started), cmp.Compare(x.ID, y.ID)) })
	slices.SortFunc(n.Queued, func(x, y Placed) int { return cmp.Or(x.Created.Compare(y.Created), cmp.Compare(x.ID, y.ID)) })
	return n
}

// Ended counts the jobs that ended since the server's start, by outcome. Jobs
// of a router are left out: they are short and would hide the rest.
func (b *Board) Ended() map[Outcome]int {
	b.mu.RLock()
	defer b.mu.RUnlock()
	counts := map[Outcome]int{}
	for o, n := range b.ended {
		if !b.machines.Router(o.Place) {
			counts[o] = n
		}
	}
	return counts
}

// Started is when the board began to count.
func (b *Board) Started() time.Time { return b.started }

// Subscribe returns a channel that gets a value after every change (notify.Hub).
func (b *Board) Subscribe() (<-chan struct{}, func()) { return b.hub.Subscribe() }
