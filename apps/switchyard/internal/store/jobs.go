package store

import (
	"context"
	"database/sql"
	"encoding/json"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
)

const jobColumns = `jobs.id, run_id, attempt, repo_id, coalesce(repos.name, ''), workflow, jobs.name, branch, labels, runner, runner_group,
	status, conclusion, created, started, completed, url`

const jobTables = " FROM jobs LEFT JOIN repos ON repos.id = jobs.repo_id "

func scanJob(rows *sql.Rows) (jobs.Job, error) {
	var j jobs.Job
	var labels string
	var created, started, completed int64
	err := rows.Scan(&j.ID, &j.RunID, &j.Attempt, &j.RepoID, &j.Repo, &j.Workflow, &j.Name, &j.Branch, &labels, &j.Runner, &j.Group,
		&j.Status, &j.Conclusion, &created, &started, &completed, &j.URL)
	if err != nil {
		return j, err
	}
	j.Created, j.Started, j.Completed = fromUnix(created), fromUnix(started), fromUnix(completed)
	j.Labels, err = parseLabels(labels)
	return j, err
}

// SaveJobs adds or updates jobs, and returns those of them that are over and
// were not known to be. A job that is over never goes back: an answer GitHub
// gives a moment later can be an older one.
func (s *Store) SaveJobs(ctx context.Context, read []jobs.Job) (ended []jobs.Job, err error) {
	err = s.write(ctx, func(tx *sql.Tx) error {
		for _, j := range read {
			var over bool
			if err := tx.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM jobs WHERE id = ? AND status = 'completed')", j.ID).Scan(&over); err != nil {
				return err
			}
			if over && !j.Ended() {
				continue
			}
			if err := saveJob(ctx, tx, j); err != nil {
				return err
			}
			if !over && j.Ended() {
				ended = append(ended, j)
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return ended, nil
}

func saveJob(ctx context.Context, tx *sql.Tx, j jobs.Job) error {
	labels, err := json.Marshal(append([]string{}, j.Labels...))
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO jobs (id, run_id, attempt, repo_id, workflow, name, branch, labels, runner, runner_group,
			status, conclusion, created, started, completed, url)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET runner = excluded.runner, runner_group = excluded.runner_group, labels = excluded.labels,
			status = excluded.status, conclusion = excluded.conclusion, started = excluded.started, completed = excluded.completed`,
		j.ID, j.RunID, j.Attempt, j.RepoID, j.Workflow, j.Name, j.Branch, string(labels), j.Runner, j.Group,
		string(j.Status), j.Conclusion, unix(j.Created), unix(j.Started), unix(j.Completed), j.URL)
	return err
}

// UnfinishedJobs are the jobs that ran or waited when they were last read.
func (s *Store) UnfinishedJobs(ctx context.Context) ([]jobs.Job, error) {
	return query(ctx, s.db, scanJob, "SELECT "+jobColumns+jobTables+"WHERE status <> 'completed'")
}
