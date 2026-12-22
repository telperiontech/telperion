// Package store keeps the history in one SQLite file. Losing it loses history
// only: the machines come from the config, their status from memory.
package store

import (
	"context"
	"database/sql"
	"io"
	"path/filepath"

	"github.com/telperiontech/telperion/libs/go-kit/sqlitex"
)

// cacheKiB keeps SQLite's page cache small (the memory target is < 64 MB RSS idle).
const cacheKiB = 1024

// Store wraps the database. All methods are safe for concurrent use.
type Store struct {
	db   *sql.DB
	path string
	open openStates
}

// Open opens (creating if needed) the database at path and migrates it.
// Use ":memory:" for tests and the demo.
func Open(ctx context.Context, path string) (*Store, error) {
	db, err := sqlitex.Open(ctx, path, migrations, sqlitex.Options{CacheKiB: cacheKiB})
	if err != nil {
		return nil, err
	}
	return &Store{db: db, path: path, open: openStates{ids: map[string]int64{}}}, nil
}

// Close closes the database.
func (s *Store) Close() error { return s.db.Close() }

// Backup writes a consistent copy to dest ("-": stdout) while the server runs.
func (s *Store) Backup(ctx context.Context, dest string, stdout io.Writer) error {
	return sqlitex.Backup(ctx, s.db, dest, filepath.Dir(s.path), stdout)
}

// Secret returns a random value stored under key, creating it on first use
// (the session signing key, so sessions survive restarts).
func (s *Store) Secret(ctx context.Context, key string, size int) ([]byte, error) {
	return sqlitex.Secret(ctx, s.db, key, size)
}
