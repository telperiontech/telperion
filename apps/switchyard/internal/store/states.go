package store

import (
	"context"
	"database/sql"
	"sync"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// openStates are the rows this process is still extending, by machine. Rows of
// an earlier process are never continued: what happened in between is unknown.
type openStates struct {
	mu  sync.Mutex
	ids map[string]int64
}

// Record ends the machine's current state at c.At and begins the changed one.
func (s *Store) Record(ctx context.Context, c machines.Change) error {
	s.open.mu.Lock()
	defer s.open.mu.Unlock()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	at := c.At.Unix()
	if _, err := tx.ExecContext(ctx, "UPDATE machine_states SET until = max(since, ?) WHERE id = ?", at, s.open.ids[c.Machine]); err != nil {
		return err
	}
	res, err := tx.ExecContext(ctx,
		"INSERT INTO machine_states (machine, since, until, online, power, busy, capacity) VALUES (?, ?, ?, ?, ?, ?, ?)",
		c.Machine, at, at, c.State.Online, string(c.State.Power), c.State.Busy, c.State.Capacity)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	s.open.ids[c.Machine] = id
	return nil
}

// Extend confirms every current state until at.
func (s *Store) Extend(ctx context.Context, at time.Time) error {
	s.open.mu.Lock()
	defer s.open.mu.Unlock()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, id := range s.open.ids {
		if _, err := tx.ExecContext(ctx, "UPDATE machine_states SET until = max(until, ?) WHERE id = ?", at.Unix(), id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Past is each machine's last time online: its newest online rows without a
// gap longer than machines.OfflineAfter between them.
func (s *Store) Past(ctx context.Context) (map[string]machines.Past, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT machine, since, until FROM machine_states WHERE online = 1 ORDER BY machine, since DESC, id DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	past := map[string]machines.Past{}
	ended := map[string]bool{}
	for rows.Next() {
		var name string
		var from, to int64
		if err := rows.Scan(&name, &from, &to); err != nil {
			return nil, err
		}
		since, until := time.Unix(from, 0), time.Unix(to, 0)
		p, found := past[name]
		if !found {
			p = machines.Past{Since: since, LastSeen: until}
		}
		ended[name] = ended[name] || p.Since.Sub(until) > machines.OfflineAfter
		if !ended[name] {
			p.Since = since
		}
		past[name] = p
	}
	return past, rows.Err()
}

// Prune deletes the states that ended before the given time and says how many.
func (s *Store) Prune(ctx context.Context, before time.Time) (int64, error) {
	res, err := s.db.ExecContext(ctx, "DELETE FROM machine_states WHERE until < ?", before.Unix())
	return affected(res, err)
}

func affected(res sql.Result, err error) (int64, error) {
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
