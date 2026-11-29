package adapter

import (
	"context"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// Commit is one commit of a release's range.
type Commit struct {
	SHA     string
	Message string // the full message: subject, body and footers
}

// CommitRange is the commits a release brings, within the package's path.
type CommitRange struct {
	Commits []Commit // newest first
	// Partial: the range has more commits than the lister reads; Commits are
	// the newest of them.
	Partial bool
	WebURL  string // the repo's web page, for links, e.g. https://github.com/owner/name
}

// CommitLister lists the commits of a release, for its notes.
type CommitLister interface {
	// Commits lists the commits after the tag from ("" for the start of the
	// history) up to and including to (a commit), that touch the package's
	// path (every commit, for a package without a path).
	Commits(ctx context.Context, pkg catalog.Package, from, to string) (CommitRange, error)
}
