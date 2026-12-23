package githubtest

import "time"

// Repo is a repo with its runs.
type Repo struct {
	ID       int64
	Name     string // owner/name
	Archived bool
	Runs     []*Run // in any order
}

// Run is a workflow run.
type Run struct {
	ID         int64
	Attempt    int // 0 is 1
	Status     string
	Conclusion string
	Created    time.Time
	Updated    time.Time // zero is Created
	Jobs       []*Job
}

// Job is a job of a run. Without a runner it is one that never started.
type Job struct {
	ID         int64
	Attempt    int // 0 is 1
	Name       string
	Labels     []string
	Runner     string
	Group      string
	Status     string
	Conclusion string
	Created    time.Time
	Started    time.Time
	Completed  time.Time
}

func (r *Run) attempt() int { return max(r.Attempt, 1) }

func (r *Run) updated() time.Time {
	if r.Updated.IsZero() {
		return r.Created
	}
	return r.Updated
}

func (r *Run) json(filler string) map[string]any {
	return map[string]any{
		"id": r.ID, "run_attempt": r.attempt(), "status": r.Status, "conclusion": orNull(r.Conclusion), "name": "CI",
		"created_at": r.Created.UTC().Format(time.RFC3339), "updated_at": r.updated().UTC().Format(time.RFC3339), "filler": filler,
	}
}

func (j *Job) json(repo string, run int64, filler string) map[string]any {
	started := j.Started
	if started.IsZero() { // as GitHub does
		started = j.Created
	}
	return map[string]any{
		"id": j.ID, "run_id": run, "run_attempt": max(j.Attempt, 1), "workflow_name": "CI", "name": j.Name, "head_branch": "main",
		"labels": append([]string{}, j.Labels...), "runner_name": orNull(j.Runner), "runner_group_name": orNull(j.Group),
		"status": j.Status, "conclusion": orNull(j.Conclusion), "created_at": orNullTime(j.Created), "started_at": orNullTime(started),
		"completed_at": orNullTime(j.Completed), "html_url": "https://github.com/" + repo + "/actions/runs/1/job/1", "filler": filler,
	}
}

func orNull(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func orNullTime(t time.Time) any {
	if t.IsZero() {
		return nil
	}
	return t.UTC().Format(time.RFC3339)
}
