package store

import (
	"context"
	"database/sql"
	"time"
)

// Repo is a watched repo, and how far it was read.
type Repo struct {
	ID   int64
	Name string // owner/name
	// Read is its last successful poll; zero before the first.
	Read time.Time
	// ListedFrom is the start of the oldest day whose runs were looked up for
	// the history; zero before the first.
	ListedFrom time.Time
}

const repoColumns = "id, name, read_at, listed_from"

func scanRepo(row interface{ Scan(...any) error }) (Repo, error) {
	var r Repo
	var read, listed int64
	err := row.Scan(&r.ID, &r.Name, &read, &listed)
	r.Read, r.ListedFrom = fromUnix(read), fromUnix(listed)
	return r, err
}

// Repos are all repos that were ever watched and still have a history.
func (s *Store) Repos(ctx context.Context) ([]Repo, error) {
	return query(ctx, s.db, func(rows *sql.Rows) (Repo, error) { return scanRepo(rows) },
		"SELECT "+repoColumns+" FROM repos ORDER BY name")
}

// WatchRepo adds a repo, or renames it, and says how far it was read.
func (s *Store) WatchRepo(ctx context.Context, id int64, name string) (Repo, error) {
	return scanRepo(s.db.QueryRowContext(ctx,
		"INSERT INTO repos (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name RETURNING "+repoColumns, id, name))
}

// MarkRead notes a successful poll.
func (s *Store) MarkRead(ctx context.Context, repo int64, at time.Time) error {
	_, err := s.db.ExecContext(ctx, "UPDATE repos SET read_at = ? WHERE id = ?", unix(at), repo)
	return err
}

// MarkListed notes that the runs from the given day on were looked up.
func (s *Store) MarkListed(ctx context.Context, repo int64, from time.Time) error {
	_, err := s.db.ExecContext(ctx, "UPDATE repos SET listed_from = ? WHERE id = ?", unix(from), repo)
	return err
}

// ForgetRepo drops what was still open in a repo that is no longer watched.
// Its finished jobs stay until Prune.
func (s *Store) ForgetRepo(ctx context.Context, repo int64) error {
	return s.write(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, "DELETE FROM jobs WHERE repo_id = ? AND status <> 'completed'", repo); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, "DELETE FROM runs WHERE repo_id = ? AND state < ?", repo, RunRead)
		return err
	})
}
