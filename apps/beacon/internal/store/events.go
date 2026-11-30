package store

import (
	"context"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Event is one logged transition.
type Event struct {
	ID      int64       `json:"id"`
	At      time.Time   `json:"at"`
	Package string      `json:"package"`
	Version string      `json:"version"`
	Stage   model.Stage `json:"stage"`
	Target  string      `json:"target,omitempty"`
	State   model.State `json:"state"`
	URL     string      `json:"url,omitempty"`
	Detail  string      `json:"detail,omitempty"`
	Ref     string      `json:"ref,omitempty"`
}

// eventColumns are the columns scanEvent reads, in its order.
const eventColumns = "id, at, package, version, stage, target, state, url, detail, ref"

func scanEvent(rows interface{ Scan(...any) error }) (Event, error) {
	var e Event
	var at int64
	err := rows.Scan(&e.ID, &at, &e.Package, &e.Version, &e.Stage, &e.Target, &e.State, &e.URL, &e.Detail, &e.Ref)
	e.At = time.Unix(at, 0)
	return e, err
}

// Events returns up to limit events older than beforeID (0: newest), newest
// first, of one package or (pkg "") all packages.
func (s *Store) Events(ctx context.Context, pkg string, beforeID int64, limit int) ([]Event, error) {
	q := "SELECT " + eventColumns + " FROM events WHERE 1 = 1"
	var args []any
	if pkg != "" {
		q += " AND package = ?"
		args = append(args, pkg)
	}
	if beforeID > 0 {
		q += " AND id < ?"
		args = append(args, beforeID)
	}
	q += " ORDER BY id DESC LIMIT ?"
	args = append(args, limit)
	rows, err := s.q.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Event{}
	for rows.Next() {
		e, err := scanEvent(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// PruneEvents keeps the newest keep events and none older than maxAge, and
// no step event, CI job or registry check (unchanged for) older than maxAge.
func (s *Store) PruneEvents(ctx context.Context, keep int, maxAge time.Duration) (int64, error) {
	before := s.now().Add(-maxAge).Unix()
	res, err := s.q.ExecContext(ctx, `DELETE FROM events WHERE at < ?
		OR id <= (SELECT id FROM events ORDER BY id DESC LIMIT 1 OFFSET ?)`, before, keep)
	if err != nil {
		return 0, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return n, err
	}
	for _, q := range []string{
		"DELETE FROM step_events WHERE at < ?",
		"DELETE FROM ci_jobs WHERE seen < ?",
		"DELETE FROM artifact_checks WHERE last < ?",
	} {
		res, err = s.q.ExecContext(ctx, q, before)
		if err != nil {
			return n, err
		}
		m, err := res.RowsAffected()
		if err != nil {
			return n, err
		}
		n += m
	}
	return n, nil
}
