package store

import (
	"context"
	"database/sql"
	"strings"
	"time"
)

// RunState says how far a run was read.
type RunState int

// The values of RunState, as stored.
const (
	RunOpen   RunState = 0 // it goes on
	RunUnread RunState = 1 // it finished, its final jobs are not read yet
	RunRead   RunState = 2 // nothing more to read, unless it is run again
)

// Run is one workflow run at its latest attempt.
type Run struct {
	ID      int64
	RepoID  int64
	Attempt int
	Created time.Time
	Updated time.Time
	State   RunState
}

// SaveRuns adds or updates runs.
func (s *Store) SaveRuns(ctx context.Context, runs []Run) error {
	return s.write(ctx, func(tx *sql.Tx) error {
		for _, r := range runs {
			if err := saveRun(ctx, tx, r); err != nil {
				return err
			}
		}
		return nil
	})
}

func saveRun(ctx context.Context, tx *sql.Tx, r Run) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO runs (id, repo_id, attempt, created, updated, state) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET attempt = excluded.attempt, updated = excluded.updated, state = excluded.state`,
		r.ID, r.RepoID, r.Attempt, unix(r.Created), unix(r.Updated), r.State)
	return err
}

// UnreadRuns are the repo's runs that are not RunRead.
func (s *Store) UnreadRuns(ctx context.Context, repo int64) ([]Run, error) {
	return query(ctx, s.db, func(rows *sql.Rows) (Run, error) {
		var r Run
		var created, updated int64
		err := rows.Scan(&r.ID, &r.RepoID, &r.Attempt, &created, &updated, &r.State)
		r.Created, r.Updated = fromUnix(created), fromUnix(updated)
		return r, err
	}, "SELECT id, repo_id, attempt, created, updated, state FROM runs WHERE repo_id = ? AND state < 2", repo)
}

// ReadAttempts says which of the runs are RunRead, and up to which attempt.
func (s *Store) ReadAttempts(ctx context.Context, ids []int64) (map[int64]int, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	read, err := query(ctx, s.db, func(rows *sql.Rows) (r Run, err error) { return r, rows.Scan(&r.ID, &r.Attempt) },
		"SELECT id, attempt FROM runs WHERE state = 2 AND id IN (?"+strings.Repeat(", ?", len(ids)-1)+")", args...)
	attempts := map[int64]int{}
	for _, r := range read {
		attempts[r.ID] = r.Attempt
	}
	return attempts, err
}

// EndRun marks a run as RunRead and drops the jobs of it that GitHub no longer
// lists, which would otherwise look unfinished for ever.
func (s *Store) EndRun(ctx context.Context, r Run) error {
	r.State = RunRead
	return s.write(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, "DELETE FROM jobs WHERE run_id = ? AND attempt <= ? AND status <> 'completed'", r.ID, r.Attempt); err != nil {
			return err
		}
		return saveRun(ctx, tx, r)
	})
}

// ForgetRun drops a run that GitHub no longer has, with its unfinished jobs.
func (s *Store) ForgetRun(ctx context.Context, id int64) error {
	return s.write(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, "DELETE FROM jobs WHERE run_id = ? AND status <> 'completed'", id); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, "DELETE FROM runs WHERE id = ?", id)
		return err
	})
}
