package store

import (
	"context"

	"github.com/telperiontech/telperion/libs/go-kit/sqlitex"
)

// Secret returns a random value stored under key, creating it on first use
// (e.g. the admin session signing key, so sessions survive restarts).
func (s *Store) Secret(ctx context.Context, key string, size int) ([]byte, error) {
	return sqlitex.Secret(ctx, s.q, key, size)
}
