package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// ArtifactCheck sums the checks of one version on its registry: when they
// started, the last one, how many, when the version was found (zero while
// it is not) and why the last one failed ("" when it answered).
type ArtifactCheck struct {
	First   time.Time
	Last    time.Time
	Count   int
	FoundAt time.Time
	Problem string
}

// RecordCheck adds one check of a version to its sum: found or not, or the
// problem that kept the registry from answering. Once found, a version stays
// found.
func (s *Store) RecordCheck(ctx context.Context, pkg, version string, found bool, problem string) error {
	now := s.unix()
	foundAt := int64(0)
	if found {
		foundAt = now
	}
	_, err := s.q.ExecContext(ctx, `INSERT INTO artifact_checks (package, version, first, last, count, found_at, problem)
		VALUES (?, ?, ?, ?, 1, ?, ?)
		ON CONFLICT (package, version) DO UPDATE SET
			last = excluded.last, count = count + 1, problem = excluded.problem,
			found_at = CASE WHEN found_at = 0 THEN excluded.found_at ELSE found_at END`,
		pkg, version, now, now, foundAt, problem)
	return err
}

// Check returns the sum of a version's checks; ok is false when it was never
// checked.
func (s *Store) Check(ctx context.Context, pkg, version string) (ArtifactCheck, bool, error) {
	var c ArtifactCheck
	var first, last, foundAt int64
	err := s.q.QueryRowContext(ctx,
		"SELECT first, last, count, found_at, problem FROM artifact_checks WHERE package = ? AND version = ?",
		pkg, version).Scan(&first, &last, &c.Count, &foundAt, &c.Problem)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return ArtifactCheck{}, false, nil
	case err != nil:
		return ArtifactCheck{}, false, err
	}
	c.First, c.Last, c.FoundAt = time.Unix(first, 0), time.Unix(last, 0), timeOrZero(foundAt)
	return c, true, nil
}
