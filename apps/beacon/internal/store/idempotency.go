package store

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"time"
)

var (
	// ErrKeyInFlight: a request with this idempotency key is still starting.
	ErrKeyInFlight = errors.New("a request with this idempotency key is still being handled; retry in a moment")
	// ErrKeyReused: the idempotency key was used for a different request.
	ErrKeyReused = errors.New("this idempotency key was used for a different request")
)

// abandonAfter is when a reserved key whose request never finished is free.
const abandonAfter = 5 * time.Minute

// ReserveKey claims an idempotency key of a caller for a request (its hash).
// It answers the run a former request with the key started (0 when the key is
// new and now reserved), ErrKeyInFlight while that request is still being
// handled, or ErrKeyReused when the key went with another request.
func (s *Store) ReserveKey(ctx context.Context, caller, key string, request []byte) (int64, error) {
	var run int64
	err := s.WithTx(ctx, func(tx *Store) error {
		var prev []byte
		var started sql.NullInt64
		var at int64
		err := tx.q.QueryRowContext(ctx,
			"SELECT request, run, at FROM idempotency_keys WHERE caller = ? AND key = ?", caller, key).Scan(&prev, &started, &at)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			_, err := tx.q.ExecContext(ctx,
				"INSERT INTO idempotency_keys (caller, key, request, at) VALUES (?, ?, ?, ?)", caller, key, request, tx.unix())
			return err
		case err != nil:
			return err
		case !started.Valid && at < tx.unix()-int64(abandonAfter.Seconds()):
			// its request never finished (Beacon stopped): the key is free again
			_, err := tx.q.ExecContext(ctx,
				"UPDATE idempotency_keys SET request = ?, at = ? WHERE caller = ? AND key = ?", request, tx.unix(), caller, key)
			return err
		case !bytes.Equal(prev, request):
			return ErrKeyReused
		case !started.Valid:
			return ErrKeyInFlight
		}
		run = started.Int64
		return nil
	})
	return run, err
}

// KeepKey records the run a reserved key's request started.
func (s *Store) KeepKey(ctx context.Context, caller, key string, run int64) error {
	_, err := s.q.ExecContext(ctx,
		"UPDATE idempotency_keys SET run = ? WHERE caller = ? AND key = ?", run, caller, key)
	return err
}

// ReleaseKey frees a reserved key whose request started nothing, so a retry
// can start it.
func (s *Store) ReleaseKey(ctx context.Context, caller, key string) error {
	_, err := s.q.ExecContext(ctx,
		"DELETE FROM idempotency_keys WHERE caller = ? AND key = ? AND run IS NULL", caller, key)
	return err
}

// PruneKeys drops the keys older than age.
func (s *Store) PruneKeys(ctx context.Context, age time.Duration) (int64, error) {
	res, err := s.q.ExecContext(ctx, "DELETE FROM idempotency_keys WHERE at < ?", s.now().Add(-age).Unix())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
