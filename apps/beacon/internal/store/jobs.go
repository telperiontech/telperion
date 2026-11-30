package store

import (
	"context"
	"encoding/json"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// SaveJobs records the jobs of a version's CI run as the CI reported them,
// and reports whether any job is new or changed. An unchanged job is not
// written.
func (s *Store) SaveJobs(ctx context.Context, pkg, version string, jobs []model.Job) (bool, error) {
	changed := false
	err := s.WithTx(ctx, func(tx *Store) error {
		for _, j := range jobs {
			steps, err := json.Marshal(j.Steps)
			if err != nil {
				return err
			}
			res, err := tx.q.ExecContext(ctx, `INSERT INTO ci_jobs
				(package, version, job, run, attempt, name, status, conclusion, started, completed, url, steps, seen)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT (package, version, job) DO UPDATE SET
					run = excluded.run, attempt = excluded.attempt, name = excluded.name, status = excluded.status,
					conclusion = excluded.conclusion, started = excluded.started, completed = excluded.completed,
					url = excluded.url, steps = excluded.steps, seen = excluded.seen
				WHERE run <> excluded.run OR attempt <> excluded.attempt OR name <> excluded.name
					OR status <> excluded.status OR conclusion <> excluded.conclusion OR started <> excluded.started
					OR completed <> excluded.completed OR url <> excluded.url OR steps <> excluded.steps`,
				pkg, version, j.ID, j.Run, j.Attempt, j.Name, j.Status, j.Conclusion,
				unixOrZero(j.Started), unixOrZero(j.Completed), j.URL, steps, tx.unix())
			if err != nil {
				return err
			}
			if n, err := res.RowsAffected(); err != nil {
				return err
			} else if n > 0 {
				changed = true
			}
		}
		return nil
	})
	return changed, err
}

// Jobs returns the recorded jobs of a version's CI runs: by run and attempt,
// then in the order they started (queued ones last), then by name.
func (s *Store) Jobs(ctx context.Context, pkg, version string) ([]model.Job, error) {
	rows, err := s.q.QueryContext(ctx, `SELECT job, run, attempt, name, status, conclusion, started, completed, url, steps
		FROM ci_jobs WHERE package = ? AND version = ?
		ORDER BY run, attempt, started = 0, started, name`, pkg, version)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Job{}
	for rows.Next() {
		var j model.Job
		var started, completed int64
		var steps []byte
		if err := rows.Scan(&j.ID, &j.Run, &j.Attempt, &j.Name, &j.Status, &j.Conclusion, &started, &completed, &j.URL, &steps); err != nil {
			return nil, err
		}
		j.Started, j.Completed = timeOrZero(started), timeOrZero(completed)
		if err := json.Unmarshal(steps, &j.Steps); err != nil {
			return nil, err
		}
		out = append(out, j)
	}
	return out, rows.Err()
}

func unixOrZero(t time.Time) int64 {
	if t.IsZero() {
		return 0
	}
	return t.Unix()
}

func timeOrZero(sec int64) time.Time {
	if sec == 0 {
		return time.Time{}
	}
	return time.Unix(sec, 0)
}
