package apitoken

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

func TestFormat(t *testing.T) {
	f := Format{Prefix: "bcn_"}
	tok, err := f.New()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(tok.Secret, "bcn_") || len(tok.Secret) != 4+52 {
		t.Fatalf("secret = %q", tok.Secret)
	}
	if tok.Secret != strings.ToLower(tok.Secret) {
		t.Fatalf("secret is not lower case: %q", tok.Secret)
	}
	if !f.Valid(tok.Secret) {
		t.Fatal("a new token is not valid")
	}
	if tok.Hint != tok.Secret[4:12] {
		t.Fatalf("hint = %q", tok.Hint)
	}
	if !tok.Hash.Equal(HashOf(tok.Secret)) || tok.Hash.Equal(HashOf(tok.Secret+"x")) {
		t.Fatal("hash does not identify the token")
	}
	other, _ := f.New()
	if other.Secret == tok.Secret {
		t.Fatal("two tokens are equal")
	}
	for _, bad := range []string{"", "bcn_", "xyz_" + tok.Secret[4:], tok.Secret + "a", tok.Secret[:len(tok.Secret)-1] + "1"} {
		if f.Valid(bad) {
			t.Errorf("Valid(%q) = true", bad)
		}
	}
}

func TestBearer(t *testing.T) {
	for h, want := range map[string]string{"Bearer abc": "abc", "bearer  abc ": "abc", "Basic abc": "", "Bearer ": "", "": ""} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		r.Header.Set("Authorization", h)
		if got, ok := Bearer(r); got != want && ok {
			t.Errorf("Bearer(%q) = %q, want %q", h, got, want)
		} else if (want != "") != ok {
			t.Errorf("Bearer(%q) ok = %v", h, ok)
		}
	}
}

func TestGuard(t *testing.T) {
	f := Format{Prefix: "t_"}
	good, _ := f.New()
	broken, _ := f.New()
	slept := 0
	g := Guard[string]{
		Format: &f,
		Sleep:  func(time.Duration) { slept++ },
		Lookup: func(_ context.Context, tok string) (string, audit.Actor, error) {
			switch tok {
			case good.Secret:
				return "bot", audit.Actor{Source: "api", Who: "token:bot"}, nil
			case broken.Secret:
				return "", audit.Actor{}, errors.New("database is gone")
			}
			return "", audit.Actor{}, ErrUnknown
		},
	}
	h := g.Require(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p, _ := Caller[string](r.Context())
		_, _ = w.Write([]byte(p + " " + audit.From(r.Context()).Who))
	}))
	call := func(auth string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		if auth != "" {
			r.Header.Set("Authorization", auth)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}

	if w := call("Bearer " + good.Secret); w.Code != http.StatusOK || w.Body.String() != "bot token:bot" {
		t.Fatalf("good token: %d %q", w.Code, w.Body.String())
	}
	other, _ := f.New()
	for _, auth := range []string{"", "Bearer nope", "Bearer " + other.Secret} {
		if w := call(auth); w.Code != http.StatusUnauthorized || w.Header().Get("WWW-Authenticate") != "Bearer" {
			t.Errorf("%q: %d", auth, w.Code)
		}
	}
	if slept != 3 {
		t.Errorf("slept %d times after unknown tokens, want 3", slept)
	}
	if w := call("Bearer " + broken.Secret); w.Code != http.StatusInternalServerError {
		t.Errorf("failed lookup: %d", w.Code)
	}
	if slept != 3 {
		t.Error("slept after a failed lookup")
	}
}
