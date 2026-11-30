package model

import "time"

// Job is one job of a CI run (its latest attempt), with its steps, as the CI
// reports it. Status and conclusion keep the CI's words (GitHub Actions:
// queued, in_progress, completed; success, failure, cancelled, skipped, ...).
type Job struct {
	ID         string    `json:"id"`
	Run        string    `json:"run"` // the CI run (the built stage's Ref)
	Attempt    int       `json:"attempt,omitempty"`
	Name       string    `json:"name"`
	Status     string    `json:"status"`
	Conclusion string    `json:"conclusion,omitempty"`
	Started    time.Time `json:"started,omitzero"`
	Completed  time.Time `json:"completed,omitzero"`
	URL        string    `json:"url,omitempty"`
	Steps      []JobStep `json:"steps"`
}

// JobStep is one step of a CI job.
type JobStep struct {
	Number     int       `json:"number"`
	Name       string    `json:"name"`
	Status     string    `json:"status"`
	Conclusion string    `json:"conclusion,omitempty"`
	Started    time.Time `json:"started,omitzero"`
	Completed  time.Time `json:"completed,omitzero"`
}

// Done reports whether the job has finished, one way or another.
func (j Job) Done() bool { return j.Status == "completed" }

// State is the job's state as a stage state.
func (j Job) State() State { return CIState(j.Status, j.Conclusion) }

// CIState maps a CI status and conclusion (a run's, a job's or a step's) to a
// stage state: pending until completed; ok for success, neutral and skipped;
// failed otherwise (failure, cancelled, timed_out, action_required, ...).
func CIState(status, conclusion string) State {
	if status != "completed" {
		return Pending // queued, in_progress, waiting, requested, pending
	}
	switch conclusion {
	case "success", "neutral", "skipped":
		return OK
	}
	return Failed
}
