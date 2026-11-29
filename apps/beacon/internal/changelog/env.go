package changelog

import (
	"context"
	"errors"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

// ErrUnknownPackage: the catalog has no package of that name.
var ErrUnknownPackage = errors.New("unknown package")

// Platform gives the reader of a package's releases.
type Platform interface {
	ReleaseLister(p catalog.Package) (adapter.ReleaseLister, bool)
}

// Env compiles changelogs from the current catalog.
type Env struct {
	Store    *store.Store
	Platform func(catalog.Catalog) (Platform, error)
}

// Changelog compiles the changelog of the package called name. A package
// that cannot have releases has a Changelog with a Note; an error is for a
// failure to read them.
func (e Env) Changelog(ctx context.Context, name string) (Changelog, error) {
	c, err := e.Store.LoadCatalog(ctx)
	if err != nil {
		return Changelog{}, err
	}
	p, ok := c.Package(name)
	if !ok {
		return Changelog{}, ErrUnknownPackage
	}
	empty := Changelog{Package: name, Entries: []Entry{}}
	if r := p.Release; r != nil && r.GitHubRelease != nil && r.GitHubRelease.TagOnly {
		empty.Note = "The package is released with tags only (tag_only), so it has no releases to compile a changelog from."
		return empty, nil
	}
	plat, err := e.Platform(c)
	if err != nil {
		return Changelog{}, err
	}
	l, ok := plat.ReleaseLister(p)
	if !ok {
		empty.Note = "Changelogs are compiled from GitHub releases; the package's repo is not on GitHub."
		return empty, nil
	}
	rels, err := l.Releases(ctx, p.Repo)
	if err != nil {
		return Changelog{}, err
	}
	return Build(p, rels)
}
