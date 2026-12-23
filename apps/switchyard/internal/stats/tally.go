package stats

import (
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// Jobs are the numbers of some finished jobs. All times are in seconds.
type Jobs struct {
	Finished int   `json:"finished"`
	Seconds  int64 `json:"seconds"` // their durations added up
	// Wait and Duration are of the jobs that a runner took; nil without one.
	Wait     *Spread `json:"wait,omitempty"`
	Duration *Spread `json:"duration,omitempty"`
	// Failed of Judged: the finished jobs that were not cancelled or skipped.
	Failed int `json:"failed"`
	Judged int `json:"judged"`
}

// Spread is the middle and the upper end of some times.
type Spread struct {
	Median int64 `json:"median"`
	// Slowest is where the slowest 5% begin; of fewer than 20 it is the slowest one.
	Slowest int64 `json:"slowest"`
}

// tally adds jobs up.
type tally struct {
	finished, failed, judged int
	waits, durations         []int32
}

func (t *tally) add(j store.EndedJob) {
	t.finished++
	switch j.Conclusion {
	case jobs.Cancelled, jobs.Skipped:
	case jobs.Failure, jobs.TimedOut:
		t.failed++
		t.judged++
	default:
		t.judged++
	}
	if j.Started.IsZero() {
		return
	}
	t.waits = append(t.waits, seconds(j.Created, j.Started))
	t.durations = append(t.durations, seconds(j.Started, j.Completed))
}

// seconds is the time between two of GitHub's times, which can be a moment out
// of order.
func seconds(from, to time.Time) int32 { return int32(max(0, to.Unix()-from.Unix())) }

func (t *tally) numbers() Jobs {
	n := Jobs{Finished: t.finished, Failed: t.failed, Judged: t.judged, Wait: spread(t.waits), Duration: spread(t.durations)}
	for _, d := range t.durations {
		n.Seconds += int64(d)
	}
	return n
}

// spread sorts all in place.
func spread(all []int32) *Spread {
	n := len(all)
	if n == 0 {
		return nil
	}
	slices.Sort(all)
	return &Spread{
		Median:  (int64(all[(n-1)/2]) + int64(all[n/2])) / 2,
		Slowest: int64(all[n*95/100]),
	}
}
