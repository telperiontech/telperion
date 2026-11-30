// Package token authenticates automation callers: API tokens created in the
// UI (stored as hashes) and API tokens declared in the config file (referenced
// secrets). Each caller has a policy (internal/access) and is named in the
// audit log as token:<name>.
package token

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/secret"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

// Format is Beacon's token format: bcn_ and 52 base32 characters.
var Format = apitoken.Format{Prefix: "bcn_"}

// Kinds of token.
const (
	KindBeacon = "beacon" // created in the UI
	KindConfig = "config" // declared in the config file
)

// ErrInvalid: the token cannot be created as asked; the message says why.
var ErrInvalid = errors.New("the token cannot be created")

// Caller is an authenticated automation caller.
type Caller struct {
	Name    string        `json:"name"`
	Kind    string        `json:"kind"`
	Policy  access.Policy `json:"policy"`
	Expires *time.Time    `json:"expires,omitempty"`
}

// Store is what tokens need from the store.
type Store interface {
	LoadCatalog(ctx context.Context) (catalog.Catalog, error)
	CreateToken(ctx context.Context, name, hint string, hash []byte, p access.Policy, expires *time.Time) (store.APIToken, error)
	TokenByHash(ctx context.Context, hash []byte) (store.APIToken, error)
	TouchToken(ctx context.Context, id int64) error
}

// Service issues tokens and finds the caller of one.
type Service struct {
	Store Store
	Now   func() time.Time
}

var validName = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{0,62}$`)

// Issue creates a token. The secret is returned once and never stored.
func (s Service) Issue(ctx context.Context, name string, p access.Policy, expires *time.Time) (string, store.APIToken, error) {
	c, err := s.Store.LoadCatalog(ctx)
	if err != nil {
		return "", store.APIToken{}, err
	}
	p = p.Normalized()
	if problems := s.problems(c, name, p, expires); len(problems) > 0 {
		return "", store.APIToken{}, fmt.Errorf("%w: %s", ErrInvalid, strings.Join(problems, "; "))
	}
	tok, err := Format.New()
	if err != nil {
		return "", store.APIToken{}, err
	}
	row, err := s.Store.CreateToken(ctx, name, tok.Hint, tok.Hash[:], p, expires)
	return tok.Secret, row, err
}

func (s Service) problems(c catalog.Catalog, name string, p access.Policy, expires *time.Time) []string {
	out := c.PolicyProblems(p)
	if !validName.MatchString(name) {
		out = append(out, "the name may have lower-case letters, digits, . _ and - (at most 63)")
	}
	if _, ok := c.TokenNamed(name); ok {
		out = append(out, "the config file has a token with this name")
	}
	if expires != nil && !expires.After(s.now()) {
		out = append(out, "the expiry is in the past")
	}
	return out
}

// Lookup finds the caller of a token: a UI token by its hash, else a config
// token by comparing it with each declared value. Revoked and expired tokens
// are apitoken.ErrUnknown. source names the interface in the audit log (api,
// mcp).
func (s Service) Lookup(ctx context.Context, tok, source string) (Caller, audit.Actor, error) {
	if c, ok, err := s.beacon(ctx, tok); err != nil || ok {
		return c, actor(source, c), err
	}
	cat, err := s.Store.LoadCatalog(ctx)
	if err != nil {
		return Caller{}, audit.Actor{}, err
	}
	for _, t := range cat.Tokens {
		if want, err := secret.Value(t.Token); err == nil && secret.TokenEqual(tok, want) {
			c := Caller{Name: t.Name, Kind: KindConfig, Policy: t.Policy}
			return c, actor(source, c), nil
		}
	}
	return Caller{}, audit.Actor{}, apitoken.ErrUnknown
}

// beacon finds an active UI token; false when there is none.
func (s Service) beacon(ctx context.Context, tok string) (Caller, bool, error) {
	if !Format.Valid(tok) {
		return Caller{}, false, nil
	}
	hash := apitoken.HashOf(tok)
	row, err := s.Store.TokenByHash(ctx, hash[:])
	switch {
	case errors.Is(err, store.ErrNoToken):
		return Caller{}, false, nil
	case err != nil:
		return Caller{}, false, err
	case !row.Active(s.now()):
		return Caller{}, false, apitoken.ErrUnknown
	}
	if err := s.Store.TouchToken(ctx, row.ID); err != nil {
		return Caller{}, false, err
	}
	return Caller{Name: row.Name, Kind: KindBeacon, Policy: row.Policy, Expires: row.Expires}, true, nil
}

// Guard authenticates requests of one interface (api, mcp) by token.
func (s Service) Guard(source string, deny func(w http.ResponseWriter, r *http.Request, err error)) apitoken.Guard[Caller] {
	return apitoken.Guard[Caller]{
		Lookup: func(ctx context.Context, tok string) (Caller, audit.Actor, error) { return s.Lookup(ctx, tok, source) },
		Deny:   deny,
	}
}

// From is the caller the guard put in ctx.
func From(ctx context.Context) (Caller, bool) { return apitoken.Caller[Caller](ctx) }

func actor(source string, c Caller) audit.Actor {
	return audit.Actor{Source: source, Who: "token:" + c.Name}
}

func (s Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}
