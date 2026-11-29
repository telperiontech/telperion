package adapter

import (
	"context"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// Release is a published release of a repo, as its host shows it.
type Release struct {
	Tag        string
	Name       string
	URL        string // its page
	Published  time.Time
	Prerelease bool
	Body       string // Markdown
	BodyHTML   string // the body as the host renders it
}

// ReleaseLister lists a repo's published releases (drafts left out), for
// changelogs.
type ReleaseLister interface {
	Releases(ctx context.Context, repo catalog.Repo) ([]Release, error)
}
