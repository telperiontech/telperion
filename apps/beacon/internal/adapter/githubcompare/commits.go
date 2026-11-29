package githubcompare

import (
	"context"
	"errors"
	"net/url"
	"strconv"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

var _ adapter.CommitLister = Changes{}

// maxPages bounds the pages of 100 commits read for one release; a longer
// range is listed partially (its newest commits).
const maxPages = 10

type listed struct {
	SHA    string `json:"sha"`
	Commit struct {
		Message string `json:"message"`
	} `json:"commit"`
}

// Commits lists from...to (compare API, in pages) and, when the package has
// a path, keeps the commits that touch it (commits API with path, newest
// first, read until a page has nothing of the range).
func (c Changes) Commits(ctx context.Context, pkg catalog.Package, from, to string) (adapter.CommitRange, error) {
	repo := pkg.Repo.GitHub
	if repo == "" {
		return adapter.CommitRange{}, errors.New("listing commits needs a GitHub repo")
	}
	out := adapter.CommitRange{WebURL: c.WebURL + "/" + repo}
	if from == "" {
		commits, partial, err := c.history(ctx, pkg, to, nil)
		out.Commits, out.Partial = toCommits(commits), partial
		return out, err
	}
	ahead, partial, err := c.compare(ctx, repo, from, to)
	if err != nil || pkg.Path == "" {
		out.Commits, out.Partial = toCommits(ahead), partial
		return out, err
	}
	inRange := map[string]bool{}
	for _, cm := range ahead {
		inRange[cm.SHA] = true
	}
	touched, _, err := c.history(ctx, pkg, to, inRange)
	if err != nil {
		return out, err
	}
	out.Commits, out.Partial = toCommits(touched), partial
	return out, nil
}

// compare lists from...to, newest first.
func (c Changes) compare(ctx context.Context, repo, from, to string) ([]listed, bool, error) {
	var all []listed
	for page := 1; page <= maxPages; page++ {
		var cmp struct {
			Total   int      `json:"total_commits"`
			Commits []listed `json:"commits"` // oldest first
		}
		path := "/compare/" + url.PathEscape(from) + "..." + url.PathEscape(to) + "?per_page=100&page=" + strconv.Itoa(page)
		if err := c.API.Do(ctx, githubapi.Call{Repo: repo, Path: path}, &cmp); err != nil {
			return nil, false, err
		}
		all = append(all, cmp.Commits...)
		if len(cmp.Commits) == 0 || len(all) >= cmp.Total {
			return newestFirst(all), false, nil
		}
	}
	return newestFirst(all), true, nil
}

// history lists the commits of to's history that touch the package's path,
// newest first. With inRange set, it keeps only those and stops at a page
// without any (the range is the newest part of the history).
func (c Changes) history(ctx context.Context, pkg catalog.Package, to string, inRange map[string]bool) ([]listed, bool, error) {
	q := url.Values{"sha": {to}, "per_page": {"100"}}
	if pkg.Path != "" {
		q.Set("path", pkg.Path)
	}
	var out []listed
	for page := 1; page <= maxPages; page++ {
		q.Set("page", strconv.Itoa(page))
		var commits []listed
		if err := c.API.Do(ctx, githubapi.Call{Repo: pkg.Repo.GitHub, Path: "/commits?" + q.Encode()}, &commits); err != nil {
			if platform.IsStatus(err, 409) { // empty repository
				return out, false, nil
			}
			return nil, false, err
		}
		kept := 0
		for _, cm := range commits {
			if inRange == nil || inRange[cm.SHA] {
				out = append(out, cm)
				kept++
			}
		}
		if len(commits) < 100 || (inRange != nil && kept == 0) {
			return out, false, nil
		}
	}
	return out, inRange == nil, nil
}

func newestFirst(cs []listed) []listed {
	out := make([]listed, len(cs))
	for i, cm := range cs {
		out[len(cs)-1-i] = cm
	}
	return out
}

func toCommits(cs []listed) []adapter.Commit {
	out := make([]adapter.Commit, 0, len(cs))
	for _, cm := range cs {
		out = append(out, adapter.Commit{SHA: cm.SHA, Message: cm.Commit.Message})
	}
	return out
}
