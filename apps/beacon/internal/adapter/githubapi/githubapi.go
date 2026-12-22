// Package githubapi makes GitHub REST calls for a repo with the App's tokens:
// a read token for reads, a repo-scoped write token for writes. The GitHub
// adapters (actions, release, dispatch, compare) share it. The calls
// themselves are go-kit's githubapp.API.
package githubapi

import (
	"context"
	"net/http"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/libs/go-kit/githubapp"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// API is GitHub's REST API (api.github.com or a GHES / test URL).
type API struct {
	Client *httpclient.Client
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
	// ETagKey makes the request conditional (httpclient.ErrNotModified when
	// nothing changed); it scopes the remembered ETag.
	ETagKey string
}

// Do sends c and decodes a JSON answer into out (nil: the body is ignored,
// e.g. 204 No Content).
func (a API) Do(ctx context.Context, c Call, out any) error {
	gc, err := a.call(ctx, c)
	if err != nil {
		return err
	}
	return a.github().Do(ctx, gc, out)
}

// Location sends c without following the redirect it answers with, and
// returns where that points (see githubapp.API.Location).
func (a API) Location(ctx context.Context, c Call) (string, error) {
	gc, err := a.call(ctx, c)
	if err != nil {
		return "", err
	}
	return a.github().Location(ctx, gc)
}

func (a API) github() githubapp.API { return githubapp.API{Client: a.Client, URL: a.URL} }

// call is c with the token it needs.
func (a API) call(ctx context.Context, c Call) (githubapp.Call, error) {
	tok, err := a.token(ctx, c)
	if err != nil {
		return githubapp.Call{}, err
	}
	return githubapp.Call{
		Method: c.Method, Path: "/repos/" + c.Repo + c.Path, Token: tok,
		Body: c.Body, Accept: c.Accept, ETagKey: c.ETagKey,
	}, nil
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
	case httpclient.IsStatus(err, http.StatusNotFound):
		return false, nil
	}
	return false, err
}
