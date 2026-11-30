package apitoken

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

// ErrUnknown is what a Lookup returns for a token that does not exist, was
// revoked or has expired. The guard does not tell the client which.
var ErrUnknown = errors.New("unknown token")

// Guard authenticates requests by their bearer token. P is what the service
// knows about a caller (e.g. its name and permissions).
type Guard[P any] struct {
	// Lookup finds the caller of a token: ErrUnknown when there is none,
	// another error when the lookup itself failed. Required.
	Lookup func(ctx context.Context, token string) (P, audit.Actor, error)
	// Format, when set, refuses malformed tokens before Lookup.
	Format *Format
	// Deny answers a refused request; err is ErrUnknown (no, malformed or
	// unknown token) or Lookup's error. Default: 401, or 500 for a failed
	// lookup, as plain text.
	Deny func(w http.ResponseWriter, r *http.Request, err error)
	// FailDelay is waited after an unknown token, slowing guessing (default
	// 1s; negative: none).
	FailDelay time.Duration
	Sleep     func(time.Duration) // default time.Sleep
}

type callerKey struct{}

// Require serves next only for requests with a known token. The caller is in
// the request's context (Caller) and so is its actor (audit.From).
func (g Guard[P]) Require(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tok, ok := Bearer(r)
		if !ok || (g.Format != nil && !g.Format.Valid(tok)) {
			g.refuse(w, r, ErrUnknown)
			return
		}
		p, actor, err := g.Lookup(r.Context(), tok)
		if err != nil {
			g.refuse(w, r, err)
			return
		}
		ctx := audit.WithActor(context.WithValue(r.Context(), callerKey{}, p), actor)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (g Guard[P]) refuse(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, ErrUnknown) {
		g.sleep()
	}
	w.Header().Set("WWW-Authenticate", `Bearer`)
	if g.Deny != nil {
		g.Deny(w, r, err)
		return
	}
	if errors.Is(err, ErrUnknown) {
		http.Error(w, "unknown token", http.StatusUnauthorized)
		return
	}
	http.Error(w, "internal error", http.StatusInternalServerError)
}

func (g Guard[P]) sleep() {
	d := g.FailDelay
	switch {
	case d < 0:
		return
	case d == 0:
		d = time.Second
	}
	if g.Sleep != nil {
		g.Sleep(d)
		return
	}
	time.Sleep(d)
}

// Caller is the caller Guard.Require put in ctx.
func Caller[P any](ctx context.Context) (P, bool) {
	p, ok := ctx.Value(callerKey{}).(P)
	return p, ok
}

// Bearer reads the token of an "Authorization: Bearer ..." header.
func Bearer(r *http.Request) (string, bool) {
	scheme, tok, ok := strings.Cut(r.Header.Get("Authorization"), " ")
	tok = strings.TrimSpace(tok)
	return tok, ok && strings.EqualFold(scheme, "Bearer") && tok != ""
}
