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

// migrations are applied in order (go-kit sqlitex, PRAGMA user_version).
// Never edit a released migration: append a new one.
var migrations = []string{schemaV1}

// A machine_states row is one unchanged state of a machine, from since to
// until (unix seconds). until of the newest row is moved on while the server
// runs, so a gap between two rows is a time in which it did not.
const schemaV1 = `
CREATE TABLE settings (
	key   TEXT PRIMARY KEY,
	value BLOB NOT NULL
);

CREATE TABLE machine_states (
	id       INTEGER PRIMARY KEY,
	machine  TEXT NOT NULL,
	since    INTEGER NOT NULL,
	until    INTEGER NOT NULL,
	online   INTEGER NOT NULL,
	power    TEXT NOT NULL DEFAULT '',
	busy     INTEGER NOT NULL DEFAULT 0,
	capacity INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX machine_states_by_machine ON machine_states (machine, since);
CREATE INDEX machine_states_by_until ON machine_states (until);
`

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
