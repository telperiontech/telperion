package github

import (
	"context"
	"fmt"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
)

// job is a job as GitHub answers it. Its steps are not read.
type job struct {
	ID          int64      `json:"id"`
	RunID       int64      `json:"run_id"`
	Attempt     int        `json:"run_attempt"`
	Workflow    string     `json:"workflow_name"`
	Name        string     `json:"name"`
	Branch      string     `json:"head_branch"`
	Labels      []string   `json:"labels"`
	Runner      string     `json:"runner_name"`
	Group       string     `json:"runner_group_name"`
	Status      string     `json:"status"`
	Conclusion  string     `json:"conclusion"`
	CreatedAt   time.Time  `json:"created_at"`
	StartedAt   *time.Time `json:"started_at"`
	CompletedAt *time.Time `json:"completed_at"`
	URL         string     `json:"html_url"`
}

// JobPage is one page of a run's jobs.
type JobPage struct {
	Total int // on all pages, as GitHub counts them
	Jobs  []jobs.Job
}

// JobsPath is the list of a run's jobs, of every attempt: one that ended
// between two polls is then still read.
func JobsPath(repo string, run int64, page int) string {
	return fmt.Sprintf("/repos/%s/actions/runs/%d/jobs?filter=all&per_page=%d&page=%d", repo, run, PageSize, page)
}

// Jobs reads a page of a run's jobs.
func (a *Account) Jobs(ctx context.Context, repo Repo, path string, conditional bool) (JobPage, error) {
	var answer struct {
		Total int   `json:"total_count"`
		Jobs  []job `json:"jobs"`
	}
	if err := a.get(ctx, path, conditional, &answer); err != nil {
		return JobPage{}, err
	}
	p := JobPage{Total: answer.Total}
	for _, j := range answer.Jobs {
		if !j.carriedOver() {
			p.Jobs = append(p.Jobs, j.job(repo))
		}
	}
	return p, nil
}

// carriedOver says whether the job did not run in its attempt. When only the
// failed jobs of a run are run again, GitHub copies the others into the new
// attempt: with a new id and creation time, but the times and the runner of
// the first one. They would count twice. A skipped job can end up to a second
// before its creation as well, hence the margin.
func (j job) carriedOver() bool {
	return j.CompletedAt != nil && j.CreatedAt.Sub(*j.CompletedAt) > 5*time.Second
}

func (j job) job(repo Repo) jobs.Job {
	out := jobs.Job{
		ID: j.ID, RunID: j.RunID, Attempt: j.Attempt, RepoID: repo.ID, Repo: repo.Name,
		Workflow: j.Workflow, Name: j.Name, Branch: j.Branch, Labels: j.Labels, Runner: j.Runner, Group: j.Group,
		Status: jobs.Status(j.Status), Conclusion: j.Conclusion, Created: j.CreatedAt, URL: j.URL,
	}
	// GitHub fills started_at of a job that has not started with its creation time.
	if j.StartedAt != nil && (out.Status == jobs.Running || out.Ended() && out.Runner != "") {
		out.Started = *j.StartedAt
	}
	if j.CompletedAt != nil && out.Ended() {
		out.Completed = *j.CompletedAt
	}
	if out.Ended() && out.Completed.IsZero() {
		out.Completed = out.Created
	}
	return out
}
