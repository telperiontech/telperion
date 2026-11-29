package sqlitex

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
)

// Querier is what *sql.DB and *sql.Tx have in common, so a store can run the
// same queries inside and outside a transaction.
type Querier interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// Secret returns the random value of size bytes stored under key in the
// settings (key TEXT PRIMARY KEY, value BLOB) table, creating it on first use.
// Services keep their session signing key this way, so sessions survive
// restarts.
func Secret(ctx context.Context, q Querier, key string, size int) ([]byte, error) {
	var v []byte
	err := q.QueryRowContext(ctx, "SELECT value FROM settings WHERE key = ?", key).Scan(&v)
	if err == nil {
		return v, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	v = make([]byte, size)
	if _, err := rand.Read(v); err != nil {
		return nil, err
	}
	if _, err := q.ExecContext(ctx, "INSERT INTO settings (key, value) VALUES (?, ?)", key, v); err != nil {
		return nil, err
	}
	return v, nil
}
