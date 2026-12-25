package store

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// Remember keeps the machines' last reports.
func (s *Store) Remember(ctx context.Context, last map[string]machines.Last) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for name, l := range last {
		report, err := json.Marshal(l.Report)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx,
			"INSERT INTO machine_reports (machine, received, report) VALUES (?1, ?2, ?3) ON CONFLICT (machine) DO UPDATE SET received = ?2, report = ?3",
			name, l.Received.Unix(), string(report)); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// LastReports are the last reports of these machines, by name. Those of others
// are deleted: a machine that was taken out of the config is gone, and no job
// must wait for it.
func (s *Store) LastReports(ctx context.Context, names []string) (map[string]machines.Last, error) {
	keep, err := json.Marshal(names)
	if err != nil {
		return nil, err
	}
	if _, err := s.db.ExecContext(ctx, "DELETE FROM machine_reports WHERE machine NOT IN (SELECT value FROM json_each(?))", string(keep)); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx, "SELECT machine, received, report FROM machine_reports")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	last := map[string]machines.Last{}
	for rows.Next() {
		var name, report string
		var received int64
		if err := rows.Scan(&name, &received, &report); err != nil {
			return nil, err
		}
		l := machines.Last{Received: time.Unix(received, 0)}
		if err := json.Unmarshal([]byte(report), &l.Report); err != nil {
			return nil, fmt.Errorf("last report of %s: %w", name, err)
		}
		last[name] = l
	}
	return last, rows.Err()
}
