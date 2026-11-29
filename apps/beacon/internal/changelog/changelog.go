// Package changelog compiles a package's full changelog from its releases:
// each release carries the notes of its version, so nothing is kept in the
// repo for it.
package changelog

import (
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/semver"
)

// Changelog is a package's releases, newest version first.
type Changelog struct {
	Package string  `json:"package"`
	Entries []Entry `json:"entries"`
	// Note says why there are no entries, when the package cannot have any.
	Note string `json:"note,omitempty"`
}

// Entry is one version's release.
type Entry struct {
	Version    string    `json:"version"`
	Tag        string    `json:"tag"`
	URL        string    `json:"url"`
	Date       time.Time `json:"date"`
	Prerelease bool      `json:"prerelease,omitempty"`
	Body       string    `json:"body"`     // Markdown
	BodyHTML   string    `json:"bodyHtml"` // as the host renders it
}

// Build keeps the releases whose tag is one of the package's versions and
// orders them by version, newest first.
func Build(p catalog.Package, rels []adapter.Release) (Changelog, error) {
	m, err := catalog.NewTagMatcher(p.Tag, p.Name)
	if err != nil {
		return Changelog{}, err
	}
	out := Changelog{Package: p.Name, Entries: []Entry{}}
	for _, r := range rels {
		if v, ok := m.Version(r.Tag); ok {
			out.Entries = append(out.Entries, Entry{
				Version: v, Tag: r.Tag, URL: r.URL, Date: r.Published, Prerelease: r.Prerelease, Body: r.Body, BodyHTML: r.BodyHTML,
			})
		}
	}
	slices.SortStableFunc(out.Entries, func(a, b Entry) int { return semver.CompareStrings(b.Version, a.Version) })
	return out, nil
}
