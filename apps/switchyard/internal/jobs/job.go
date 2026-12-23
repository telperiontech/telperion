// Package jobs has the GitHub Actions jobs as Switchyard knows them, and the
// board of those that run or wait right now.
package jobs

import (
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

// Status is a job's state, in GitHub's words.
type Status string

// The values of Status that matter here. Others ("waiting" for an approval,
// "pending" on a concurrency group) wait for something else than a runner.
const (
	Queued    Status = "queued" // waits for a runner
	Running   Status = "in_progress"
	Completed Status = "completed"
)

// The conclusions that count as a failure.
const (
	Failure  = "failure"
	TimedOut = "timed_out"
)

// The conclusions that say nothing about the job itself.
const (
	Cancelled = "cancelled"
	Skipped   = "skipped"
)

// Stale is the conclusion of a job GitHub never finished although its run is over.
const Stale = "stale"

// Job is one job of a workflow run.
type Job struct {
	ID         int64
	RunID      int64
	Attempt    int // of the run
	RepoID     int64
	Repo       string // owner/name
	Workflow   string
	Name       string
	Branch     string
	Labels     []string
	Runner     string // the runner's name; "" before one took the job
	Group      string // the runner's group
	Status     Status
	Conclusion string // once completed
	Created    time.Time
	Started    time.Time // zero until a runner took it
	Completed  time.Time // zero until then
	URL        string
}

// Ended says whether the job is over.
func (j Job) Ended() bool { return j.Status == Completed }

// Matching is what the job's place depends on.
func (j Job) Matching() match.Job {
	return match.Job{Labels: j.Labels, Runner: j.Runner, Group: j.Group, Ended: j.Ended()}
}

// equal says whether nothing a reader could see differs.
func (j Job) equal(o Job) bool {
	labels, others := j.Labels, o.Labels
	j.Labels, o.Labels = nil, nil
	return slices.Equal(labels, others) && j.comparable() == o.comparable()
}

// comparable is the job without its labels, with its times as numbers.
func (j Job) comparable() [16]any {
	return [...]any{
		j.ID, j.RunID, j.Attempt, j.RepoID, j.Repo, j.Workflow, j.Name, j.Branch, j.Runner, j.Group,
		j.Status, j.Conclusion, j.Created.Unix(), j.Started.Unix(), j.Completed.Unix(), j.URL,
	}
}

// Placed is a job and where it runs, ran or waits (match.Machines.Place).
type Placed struct {
	Job
	Place string
}
