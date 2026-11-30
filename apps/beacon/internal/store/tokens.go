package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
)

var (
	// ErrNoToken: no active token with that name or hash.
	ErrNoToken = errors.New("no such token")
	// ErrTokenExists: an active token already has the name.
	ErrTokenExists = errors.New("a token with this name exists; revoke it first or choose another name")
)

// APIToken is a token created in the UI, as stored: never the token itself.
type APIToken struct {
	ID       int64         `json:"-"`
	Name     string        `json:"name"`
	Hint     string        `json:"hint"`
	Policy   access.Policy `json:"policy"`
	Created  time.Time     `json:"created"`
	Expires  *time.Time    `json:"expires,omitempty"`
	LastUsed *time.Time    `json:"lastUsed,omitempty"`
	Revoked  *time.Time    `json:"revoked,omitempty"`
}

// Active reports whether the token is neither revoked nor expired at now.
func (t APIToken) Active(now time.Time) bool {
	return t.Revoked == nil && (t.Expires == nil || now.Before(*t.Expires))
}

// touchEvery is how often last_used is written for a token in use.
const touchEvery = 60

const tokenColumns = "id, name, hint, policy, created_at, expires_at, last_used, revoked_at"

// CreateToken stores a new token by its hash.
func (s *Store) CreateToken(ctx context.Context, name, hint string, hash []byte, p access.Policy, expires *time.Time) (APIToken, error) {
	policy, err := json.Marshal(p)
	if err != nil {
		return APIToken{}, err
	}
	res, err := s.q.ExecContext(ctx,
		"INSERT INTO api_tokens (name, hint, hash, policy, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
		name, hint, hash, policy, s.unix(), unixOrNil(expires))
	if err != nil && strings.Contains(err.Error(), "UNIQUE constraint failed: api_tokens.name") {
		return APIToken{}, ErrTokenExists
	}
	if err != nil {
		return APIToken{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return APIToken{}, err
	}
	return s.token(ctx, "WHERE id = ?", id)
}

// Tokens lists the tokens, active ones first, then by name.
func (s *Store) Tokens(ctx context.Context) ([]APIToken, error) {
	rows, err := s.q.QueryContext(ctx,
		"SELECT "+tokenColumns+" FROM api_tokens ORDER BY revoked_at IS NOT NULL, name, id DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []APIToken{}
	for rows.Next() {
		t, err := scanToken(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// TokenByHash finds the token with this hash, whatever its state.
func (s *Store) TokenByHash(ctx context.Context, hash []byte) (APIToken, error) {
	return s.token(ctx, "WHERE hash = ?", hash)
}

// RevokeToken revokes the active token with this name.
func (s *Store) RevokeToken(ctx context.Context, name string) error {
	res, err := s.q.ExecContext(ctx,
		"UPDATE api_tokens SET revoked_at = ? WHERE name = ? AND revoked_at IS NULL", s.unix(), name)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return errors.Join(err, ErrNoToken)
	}
	return nil
}

// TouchToken records that a token was used; at most once a minute, so a busy
// caller does not write on every request.
func (s *Store) TouchToken(ctx context.Context, id int64) error {
	now := s.unix()
	_, err := s.q.ExecContext(ctx,
		"UPDATE api_tokens SET last_used = ? WHERE id = ? AND (last_used IS NULL OR last_used <= ?)", now, id, now-touchEvery)
	return err
}

func (s *Store) token(ctx context.Context, where string, arg any) (APIToken, error) {
	t, err := scanToken(s.q.QueryRowContext(ctx, "SELECT "+tokenColumns+" FROM api_tokens "+where, arg))
	if errors.Is(err, sql.ErrNoRows) {
		return APIToken{}, ErrNoToken
	}
	return t, err
}

func scanToken(row interface{ Scan(...any) error }) (APIToken, error) {
	var t APIToken
	var policy []byte
	var created int64
	var expires, used, revoked sql.NullInt64
	if err := row.Scan(&t.ID, &t.Name, &t.Hint, &policy, &created, &expires, &used, &revoked); err != nil {
		return APIToken{}, err
	}
	t.Created, t.Expires, t.LastUsed, t.Revoked = time.Unix(created, 0), timeOrNil(expires), timeOrNil(used), timeOrNil(revoked)
	return t, json.Unmarshal(policy, &t.Policy)
}

func unixOrNil(t *time.Time) any {
	if t == nil {
		return nil
	}
	return t.Unix()
}

func timeOrNil(v sql.NullInt64) *time.Time {
	if !v.Valid {
		return nil
	}
	t := time.Unix(v.Int64, 0)
	return &t
}
