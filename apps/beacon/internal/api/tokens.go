package api

import (
	"errors"
	"net/http"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

// tokenView is an API token as the Tokens page lists it: from the UI (with
// its hint and dates) or from the config file (read-only). Never the token.
type tokenView struct {
	Name     string        `json:"name"`
	Kind     string        `json:"kind"` // beacon | config
	Hint     string        `json:"hint,omitempty"`
	Policy   access.Policy `json:"policy"`
	State    string        `json:"state"` // active | expired | revoked
	Created  *time.Time    `json:"created,omitempty"`
	Expires  *time.Time    `json:"expires,omitempty"`
	LastUsed *time.Time    `json:"lastUsed,omitempty"`
	Revoked  *time.Time    `json:"revoked,omitempty"`
}

// newToken is POST /api/tokens.
type newToken struct {
	Name   string        `json:"name"`
	Policy access.Policy `json:"policy"`
	// ExpiresInDays: 0 or absent never expires.
	ExpiresInDays int `json:"expiresInDays,omitempty"`
}

// tokens lists the config file's tokens, then the UI's.
func (s server) tokens(w http.ResponseWriter, r *http.Request) {
	c, err := s.Store.LoadCatalog(r.Context())
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	rows, err := s.Store.Tokens(r.Context())
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	out := make([]tokenView, 0, len(c.Tokens)+len(rows))
	for _, t := range c.Tokens {
		out = append(out, tokenView{Name: t.Name, Kind: token.KindConfig, Policy: t.Policy, State: "active"})
	}
	now := s.now()
	for _, t := range rows {
		out = append(out, viewOf(t, now))
	}
	writeJSON(w, http.StatusOK, out)
}

// createToken issues a token; its secret is in this answer only.
func (s server) createToken(w http.ResponseWriter, r *http.Request) {
	var body newToken
	if !readJSON(w, r, &body) {
		return
	}
	var expires *time.Time
	if body.ExpiresInDays < 0 {
		writeError(w, http.StatusUnprocessableEntity, "expiresInDays cannot be negative")
		return
	}
	if body.ExpiresInDays > 0 {
		t := s.now().AddDate(0, 0, body.ExpiresInDays)
		expires = &t
	}
	ctx := audit.WithActor(r.Context(), actor(r))
	secret, row, err := s.Tokens.Issue(ctx, body.Name, body.Policy, expires)
	switch {
	case errors.Is(err, token.ErrInvalid), errors.Is(err, store.ErrTokenExists):
		writeError(w, http.StatusUnprocessableEntity, err.Error())
		return
	case err != nil:
		s.respond(w, nil, err)
		return
	}
	_ = s.Store.Audit(ctx, "token.create", "token "+row.Name, scopesDetail(row.Policy))
	writeJSON(w, http.StatusCreated, map[string]any{"token": viewOf(row, s.now()), "secret": secret})
}

func (s server) revokeToken(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	ctx := audit.WithActor(r.Context(), actor(r))
	err := s.Store.RevokeToken(ctx, name)
	switch {
	case errors.Is(err, store.ErrNoToken):
		writeError(w, http.StatusNotFound, "no active token with this name")
	case err != nil:
		s.respond(w, nil, err)
	default:
		_ = s.Store.Audit(ctx, "token.revoke", "token "+name, "")
		w.WriteHeader(http.StatusNoContent)
	}
}

func viewOf(t store.APIToken, now time.Time) tokenView {
	state := "active"
	switch {
	case t.Revoked != nil:
		state = "revoked"
	case !t.Active(now):
		state = "expired"
	}
	created := t.Created
	return tokenView{
		Name: t.Name, Kind: token.KindBeacon, Hint: t.Hint, Policy: t.Policy, State: state,
		Created: &created, Expires: t.Expires, LastUsed: t.LastUsed, Revoked: t.Revoked,
	}
}

func scopesDetail(p access.Policy) string {
	out := "scopes:"
	for _, sc := range p.Scopes {
		out += " " + string(sc)
	}
	return out
}

func (s server) now() time.Time {
	if s.Tokens.Now != nil {
		return s.Tokens.Now()
	}
	return time.Now()
}
