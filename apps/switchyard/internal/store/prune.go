package store

import (
	"context"
	"time"
)

// Pruned says how many rows Prune deleted.
type Pruned struct{ States, Jobs int64 }

// Prune deletes what ended before the given time: machine states, jobs, the
// runs they belong to, and repos that are no longer read and have no job left.
func (s *Store) Prune(ctx context.Context, before time.Time) (Pruned, error) {
	var p Pruned
	at := before.Unix()
	for _, d := range []struct {
		stmt  string
		count *int64
	}{
		{"DELETE FROM machine_states WHERE until < ?", &p.States},
		{"DELETE FROM jobs WHERE status = 'completed' AND completed < ?", &p.Jobs},
		{"DELETE FROM runs WHERE updated < ? AND state <> 0", new(int64)},
		{"DELETE FROM repos WHERE read_at BETWEEN 1 AND ? - 1 AND NOT EXISTS (SELECT 1 FROM jobs WHERE repo_id = repos.id)", new(int64)},
	} {
		res, err := s.db.ExecContext(ctx, d.stmt, at)
		if err != nil {
			return p, err
		}
		if *d.count, err = res.RowsAffected(); err != nil {
			return p, err
		}
	}
	return p, nil
}
