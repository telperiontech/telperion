package githubapp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Installation is the App installed on an organization or a personal account.
type Installation struct {
	ID      int64 `json:"id"`
	Account struct {
		Login string `json:"login"`
		Type  string `json:"type"` // Organization or User
	} `json:"account"`
	RepositorySelection string            `json:"repository_selection"` // all or selected
	Permissions         map[string]string `json:"permissions"`          // what was granted
	// SuspendedAt is set while the installation is suspended; GitHub then
	// refuses tokens for it.
	SuspendedAt *time.Time `json:"suspended_at"`
}

// Repository is a repo an installation covers.
type Repository struct {
	ID       int64  `json:"id"`
	FullName string `json:"full_name"` // owner/name
	Private  bool   `json:"private"`
	Archived bool   `json:"archived"`
	HTMLURL  string `json:"html_url"`
}

// InstallationBudget is the Call.BudgetKey for requests with a token of an
// installation: GitHub limits each installation separately, so an App on
// several accounts should not mix them in the host's budget.
func InstallationBudget(installation int64) string {
	return "github-installation:" + strconv.FormatInt(installation, 10)
}

// Installations lists where the App is installed, suspended ones included.
func (a *App) Installations(ctx context.Context) ([]Installation, error) {
	list, err := pages(ctx, "/app/installations", a.pageAsApp,
		func(p []Installation) []Installation { return p })
	if err != nil {
		return nil, fmt.Errorf("list the App's installations: %w", err)
	}
	return list, nil
}

// Repositories lists the repos an installation covers, read with a token that
// has only Metadata: read and counted in the installation's budget
// (InstallationBudget).
func (a *App) Repositories(ctx context.Context, installation int64) ([]Repository, error) {
	type page struct {
		Repositories []Repository `json:"repositories"`
	}
	read := func(ctx context.Context, path string, each func(*http.Response) error) error {
		tok, err := a.Token(ctx, installation, Scope{Permissions: map[string]string{"metadata": "read"}})
		if err != nil {
			return err
		}
		return a.api.do(ctx, Call{Path: path, Token: tok, BudgetKey: InstallationBudget(installation)}, each)
	}
	list, err := pages(ctx, "/installation/repositories", read,
		func(p page) []Repository { return p.Repositories })
	if err != nil {
		return nil, fmt.Errorf("list the repos of installation %d: %w", installation, err)
	}
	return list, nil
}

// pageAsApp reads one page as the App itself. The JWT is made for each page,
// so a long list does not outlive it.
func (a *App) pageAsApp(ctx context.Context, path string, each func(*http.Response) error) error {
	jwt, err := a.jwt()
	if err != nil {
		return err
	}
	return a.api.do(ctx, Call{Path: path, Token: jwt}, each)
}

// pages reads every page of a list, 100 items each, for as long as the Link
// header names a next one. It counts pages itself instead of following the
// link, so a token never goes to an address an answer chose.
func pages[Page, Item any](
	ctx context.Context, path string,
	get func(ctx context.Context, path string, read func(*http.Response) error) error,
	items func(Page) []Item,
) ([]Item, error) {
	var all []Item
	for n, more := 1, true; more; n++ {
		var page Page
		err := get(ctx, path+"?per_page=100&page="+strconv.Itoa(n), func(resp *http.Response) error {
			more = strings.Contains(resp.Header.Get("Link"), `rel="next"`)
			return json.NewDecoder(resp.Body).Decode(&page)
		})
		if err != nil {
			return nil, err
		}
		all = append(all, items(page)...)
	}
	return all, nil
}
