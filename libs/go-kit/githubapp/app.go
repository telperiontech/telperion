// Package githubapp is access to GitHub as a GitHub App: installation tokens
// with chosen permissions (cached in memory, refreshed before they expire),
// the App's installations and the repos of each, and REST calls with a token
// through httpclient (conditional requests, rate-limit budget).
package githubapp

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// Scope limits an installation token. The App must have been granted at least
// these permissions, or minting fails with status 422.
type Scope struct {
	// Permissions by name, e.g. {"metadata": "read", "actions": "read"}.
	// Empty: everything the App was granted.
	Permissions map[string]string `json:"permissions,omitempty"`
	// Repositories are the names (without the owner) of the repos the token is
	// for. Empty: every repo of the installation.
	Repositories []string `json:"repositories,omitempty"`
}

// App authenticates as a GitHub App: a JWT signed with the App's private key
// finds installations and mints tokens for them. A token is cached until five
// minutes before it expires. Make one with New. Safe for concurrent use.
type App struct {
	api API
	id  int64
	key *rsa.PrivateKey
	now func() time.Time

	mu       sync.Mutex
	installs map[string]int64 // owner/name → installation id
	tokens   map[tokenKey]token
}

type tokenKey struct {
	install int64
	scope   string // the scope as JSON (map keys are sorted)
}

type token struct {
	value   string
	expires time.Time
}

// New returns the App with this App ID and private key (see ParseRSAKey).
func New(api API, appID int64, key *rsa.PrivateKey) *App {
	return &App{
		api: api, id: appID, key: key, now: time.Now,
		installs: map[string]int64{}, tokens: map[tokenKey]token{},
	}
}

// InstallationID returns the installation that covers the repo "owner/name".
// It is remembered until Token finds that installation gone.
func (a *App) InstallationID(ctx context.Context, repo string) (int64, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if id, ok := a.installs[repo]; ok {
		return id, nil
	}
	var inst struct {
		ID int64 `json:"id"`
	}
	if err := a.call(ctx, Call{Path: "/repos/" + repo + "/installation"}, &inst); err != nil {
		return 0, fmt.Errorf("find the App installation of %s: %w", repo, err)
	}
	a.installs[repo] = inst.ID
	return inst.ID, nil
}

// Token returns a token of an installation, limited to scope: a cached one, or
// a new one when that has less than five minutes left. Errors are the
// request's (a *httpclient.StatusError for a refusal), so the caller can say
// what the token was for.
func (a *App) Token(ctx context.Context, installation int64, scope Scope) (string, error) {
	scopeJSON, err := json.Marshal(scope)
	if err != nil {
		return "", err
	}
	key := tokenKey{install: installation, scope: string(scopeJSON)}
	a.mu.Lock()
	defer a.mu.Unlock()
	if t, ok := a.tokens[key]; ok && a.now().Before(t.expires.Add(-5*time.Minute)) {
		return t.value, nil
	}
	var tok struct {
		Token     string    `json:"token"`
		ExpiresAt time.Time `json:"expires_at"`
	}
	path := "/app/installations/" + strconv.FormatInt(installation, 10) + "/access_tokens"
	if err := a.call(ctx, Call{Method: http.MethodPost, Path: path, Body: scope}, &tok); err != nil {
		if httpclient.IsStatus(err, http.StatusNotFound) { // uninstalled: look its repos up again next time
			maps.DeleteFunc(a.installs, func(_ string, id int64) bool { return id == installation })
		}
		return "", err
	}
	a.tokens[key] = token{value: tok.Token, expires: tok.ExpiresAt}
	return tok.Token, nil
}

// call sends c as the App itself.
func (a *App) call(ctx context.Context, c Call, out any) error {
	jwt, err := a.jwt()
	if err != nil {
		return err
	}
	c.Token = jwt
	return a.api.Do(ctx, c, out)
}

// jwt is the App's RS256 JSON Web Token, valid for nine minutes (GitHub allows
// ten) and backdated a minute for clock drift.
func (a *App) jwt() (string, error) {
	now := a.now()
	enc := base64.RawURLEncoding
	header := enc.EncodeToString([]byte(`{"alg":"RS256","typ":"JWT"}`))
	claims, _ := json.Marshal(map[string]any{
		"iat": now.Add(-time.Minute).Unix(), "exp": now.Add(9 * time.Minute).Unix(),
		"iss": strconv.FormatInt(a.id, 10),
	})
	signing := header + "." + enc.EncodeToString(claims)
	sum := sha256.Sum256([]byte(signing))
	sig, err := rsa.SignPKCS1v15(rand.Reader, a.key, crypto.SHA256, sum[:])
	if err != nil {
		return "", err
	}
	return signing + "." + enc.EncodeToString(sig), nil
}
