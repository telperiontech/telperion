package secret

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/libs/go-kit/githubapp"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// Permissions of the tokens Beacon mints. Observing needs only read access;
// actions (tags, releases, dispatches, re-runs) get a token with write access
// that is limited to the one repo they act on. The App must have been granted
// at least these, or minting fails.
var (
	ReadPermissions  = map[string]string{"metadata": "read", "contents": "read", "actions": "read"}
	WritePermissions = map[string]string{"metadata": "read", "contents": "write", "actions": "write"}
	// PullRequestPermissions: update-deps with via: pr (branch, commit, PR).
	PullRequestPermissions = map[string]string{"metadata": "read", "contents": "write", "pull_requests": "write"}
)

// GitHubApp gives the adapters the tokens they need for a repo; go-kit's
// githubapp mints and caches them. Safe for concurrent use.
type GitHubApp struct {
	app *githubapp.App
}

// NewGitHubApp reads the App's private key (PKCS#1 or PKCS#8 PEM).
func NewGitHubApp(cfg catalog.GitHubApp, client *httpclient.Client) (*GitHubApp, error) {
	pemText, err := Value(cfg.PrivateKey)
	if err != nil {
		return nil, fmt.Errorf("GitHub App private key: %w", err)
	}
	key, err := githubapp.ParseRSAKey([]byte(pemText))
	if err != nil {
		return nil, fmt.Errorf("GitHub App private key: %w", err)
	}
	return &GitHubApp{app: githubapp.New(githubapp.API{Client: client, URL: cfg.APIURL}, cfg.AppID, key)}, nil
}

// Token returns a read-only installation token for the repo "owner/name". It
// covers the whole installation, so the installation's repos share it.
func (a *GitHubApp) Token(ctx context.Context, repo string) (string, error) {
	return a.mint(ctx, repo, githubapp.Scope{Permissions: ReadPermissions}, "")
}

// WriteToken returns a token that may write to the repo "owner/name" (and
// only to it).
func (a *GitHubApp) WriteToken(ctx context.Context, repo string) (string, error) {
	return a.mint(ctx, repo, oneRepo(repo, WritePermissions),
		"mint a write token for %s (does the App have Contents and Actions: read and write?): %w")
}

// PullRequestToken returns a token that may push a branch and open pull
// requests in the repo "owner/name" (and only in it).
func (a *GitHubApp) PullRequestToken(ctx context.Context, repo string) (string, error) {
	return a.mint(ctx, repo, oneRepo(repo, PullRequestPermissions),
		"mint a pull request token for %s (does the App have Contents and Pull requests: read and write?): %w")
}

// mint returns a token of repo's installation. ungranted is the error format
// (repo, cause) for a scope the App was not granted; "" for no special one.
func (a *GitHubApp) mint(ctx context.Context, repo string, scope githubapp.Scope, ungranted string) (string, error) {
	id, err := a.app.InstallationID(ctx, repo)
	if err != nil {
		return "", err
	}
	tok, err := a.app.Token(ctx, id, scope)
	switch {
	case err == nil:
		return tok, nil
	case ungranted != "" && httpclient.IsStatus(err, http.StatusUnprocessableEntity):
		return "", fmt.Errorf(ungranted, repo, err)
	}
	return "", fmt.Errorf("mint an installation token for %s: %w", repo, err)
}

func oneRepo(repo string, permissions map[string]string) githubapp.Scope {
	_, name, _ := strings.Cut(repo, "/")
	return githubapp.Scope{Permissions: permissions, Repositories: []string{name}}
}
