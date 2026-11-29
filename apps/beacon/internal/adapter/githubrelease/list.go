package githubrelease

import (
	"context"
	"errors"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// Releases implements adapter.ReleaseLister: the Releases API, with the body
// in Markdown and as GitHub renders it.
type Releases struct {
	API githubapi.API
}

var _ adapter.ReleaseLister = Releases{}

// maxPages bounds the pages of 100 releases read for one changelog.
const maxPages = 20

// Releases reads every page (newest first, as GitHub lists them) and leaves
// out drafts.
func (l Releases) Releases(ctx context.Context, repo catalog.Repo) ([]adapter.Release, error) {
	if repo.GitHub == "" {
		return nil, errors.New("releases are read from a GitHub repo")
	}
	var out []adapter.Release
	for page := 1; page <= maxPages; page++ {
		var rels []struct {
			Tag        string    `json:"tag_name"`
			Name       string    `json:"name"`
			URL        string    `json:"html_url"`
			Draft      bool      `json:"draft"`
			Prerelease bool      `json:"prerelease"`
			Published  time.Time `json:"published_at"`
			Body       string    `json:"body"`
			BodyHTML   string    `json:"body_html"`
		}
		err := l.API.Do(ctx, githubapi.Call{
			Repo: repo.GitHub, Path: "/releases?per_page=100&page=" + strconv.Itoa(page), Accept: "application/vnd.github.full+json",
		}, &rels)
		if err != nil {
			return nil, err
		}
		for _, r := range rels {
			if !r.Draft {
				out = append(out, adapter.Release{
					Tag: r.Tag, Name: r.Name, URL: r.URL, Published: r.Published, Prerelease: r.Prerelease, Body: r.Body, BodyHTML: r.BodyHTML,
				})
			}
		}
		if len(rels) < 100 {
			break
		}
	}
	return out, nil
}
