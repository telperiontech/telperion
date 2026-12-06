package store

import (
	"context"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// UnreportedRuns returns the finished runs not yet reported (notify), oldest
// first. A resumed run is reported again when it finishes again.
func (s *Store) UnreportedRuns(ctx context.Context) ([]model.Run, error) {
	return s.runs(ctx, "WHERE notified = 0 AND state != ? ORDER BY id", model.RunRunning)
}

// MarkReported records that a finished run was reported.
func (s *Store) MarkReported(ctx context.Context, run int64) error {
	_, err := s.q.ExecContext(ctx, "UPDATE plan_runs SET notified = 1 WHERE id = ? AND state != ?", run, model.RunRunning)
	return err
}
