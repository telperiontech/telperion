// Package githubapi makes GitHub REST calls for a repo with the App's tokens:
// a read token for reads, a repo-scoped write token for writes. The GitHub
// adapters (actions, release, dispatch, compare) share it.
package githubapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// API is GitHub's REST API (api.github.com or a GHES / test URL).
type API struct {
	Client *platform.Client
	URL    string // e.g. https://api.github.com
	Tokens adapter.GitHubTokens
}

// Call is one request about a repo.
type Call struct {
	Method string // default GET
	Repo   string // owner/name
	Path   string // after /repos/{owner}/{name}, e.g. /releases
	Body   any    // JSON-encoded when set
	Write  bool   // use a write token
	// PullRequests: use a token that may also open pull requests (it can
	// read and write them); implies Write.
	PullRequests bool
	// Accept is the media type asked for; default application/vnd.github+json.
	Accept string
	// ETagKey makes the request conditional (platform.ErrNotModified when
	// nothing changed); it scopes the remembered ETag.
	ETagKey string
}

// Do sends c and decodes a JSON answer into out (nil: the body is ignored,
// e.g. 204 No Content).
func (a API) Do(ctx context.Context, c Call, out any) error {
	r, err := a.request(ctx, c)
	if err != nil {
		return err
	}
	return a.Client.Do(ctx, r, func(resp *http.Response) error {
		if out == nil {
			_, err := io.Copy(io.Discard, resp.Body)
			return err
		}
		return json.NewDecoder(resp.Body).Decode(out)
	})
}

// Location sends c without following the redirect it answers with, and
// returns where that points: e.g. a job log's short-lived signed URL, which
// is then fetched without the token. Errors are the request's; an answer
// that is not a redirect is one too.
func (a API) Location(ctx context.Context, c Call) (string, error) {
	r, err := a.request(ctx, c)
	if err != nil {
		return "", err
	}
	r.NoRedirect = true
	err = a.Client.Do(ctx, r, func(resp *http.Response) error {
		return fmt.Errorf("answered %d, not a redirect", resp.StatusCode)
	})
	var se *platform.StatusError
	if !errors.As(err, &se) || se.Code < 300 || se.Code > 399 {
		return "", err
	}
	loc, perr := url.Parse(se.Header.Get("Location"))
	if perr != nil || se.Header.Get("Location") == "" {
		return "", errors.New("a redirect without a usable Location")
	}
	base, _ := url.Parse(r.URL)
	return base.ResolveReference(loc).String(), nil
}

// request builds c with the token it needs.
func (a API) request(ctx context.Context, c Call) (platform.Request, error) {
	tok, err := a.token(ctx, c)
	if err != nil {
		return platform.Request{}, err
	}
	h := http.Header{}
	h.Set("Accept", "application/vnd.github+json")
	if c.Accept != "" {
		h.Set("Accept", c.Accept)
	}
	h.Set("X-GitHub-Api-Version", "2022-11-28")
	if tok != "" {
		h.Set("Authorization", "Bearer "+tok)
	}
	r := platform.Request{
		Method: c.Method, URL: a.URL + "/repos/" + c.Repo + c.Path, Header: h,
		Conditional: c.ETagKey != "", ETagKey: c.ETagKey,
	}
	if c.Body != nil {
		b, err := json.Marshal(c.Body)
		if err != nil {
			return platform.Request{}, err
		}
		r.Body = bytes.NewReader(b)
		h.Set("Content-Type", "application/json")
	}
	return r, nil
}

func (a API) token(ctx context.Context, c Call) (string, error) {
	switch {
	case c.PullRequests:
		return a.Tokens.PullRequestToken(ctx, c.Repo)
	case c.Write:
		return a.Tokens.WriteToken(ctx, c.Repo)
	}
	return a.Tokens.Token(ctx, c.Repo)
}

// RefExists reports whether a git ref (e.g. "tags/js-utils-v1.0.0") exists,
// reading with the token for reads.
func (a API) RefExists(ctx context.Context, repo, ref string) (bool, error) {
	err := a.Do(ctx, Call{Repo: repo, Path: "/git/ref/" + ref}, nil)
	switch {
	case err == nil:
		return true, nil
	case platform.IsStatus(err, http.StatusNotFound):
		return false, nil
	}
	return false, err
}
