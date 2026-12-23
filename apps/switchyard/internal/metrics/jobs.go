package metrics

import (
	"cmp"
	"io"
	"maps"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/libs/go-kit/promtext"
)

// writeJobs writes the job metrics. Every machine has a queue sample, 0 when
// nothing waits, so an alert about it ends.
func writeJobs(w io.Writer, board *jobs.Board, at time.Time) {
	now := board.Now()
	waiting, oldest := map[string]int{}, map[string]float64{}
	for _, j := range now.Queued {
		waiting[j.Place]++
		oldest[j.Place] = max(oldest[j.Place], at.Sub(j.Created).Seconds())
	}
	places := board.Machines().Places()
	promtext.Header(w, "switchyard_jobs_queued", "gauge", "Jobs that wait for a runner.")
	for _, p := range places {
		promtext.Sample(w, "switchyard_jobs_queued", float64(waiting[p]), "machine", p)
	}
	promtext.Header(w, "switchyard_oldest_queued_seconds", "gauge", "How long the longest waiting job has waited; 0 when none waits.")
	for _, p := range places {
		promtext.Sample(w, "switchyard_oldest_queued_seconds", oldest[p], "machine", p)
	}

	ended := board.Ended()
	promtext.Header(w, "switchyard_jobs_total", "counter", "Jobs that ended since the server's start, without runner-route's own.")
	for _, o := range slices.SortedFunc(maps.Keys(ended), func(a, b jobs.Outcome) int {
		return cmp.Or(cmp.Compare(a.Place, b.Place), cmp.Compare(a.Conclusion, b.Conclusion))
	}) {
		promtext.Sample(w, "switchyard_jobs_total", float64(ended[o]), "machine", o.Place, "conclusion", o.Conclusion)
	}

	// The account that was read the longest ago; one that never was counts
	// from the server's start.
	age := 0.0
	for _, s := range now.Sources {
		read := s.Read
		if read.IsZero() {
			read = board.Started()
		}
		age = max(age, at.Sub(read).Seconds())
	}
	promtext.Header(w, "switchyard_github_last_success_seconds", "gauge", "Seconds since GitHub was last read, for the account where that is longest ago.")
	promtext.Sample(w, "switchyard_github_last_success_seconds", age)
}
