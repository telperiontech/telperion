// Package notes writes a release's notes from the commits it brings, grouped
// by Conventional Commits type. The format is fixed, so that a changelog
// compiled from the releases reads the same for every version.
package notes

import (
	"fmt"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
)

// Release is what the notes of one release are written from.
type Release struct {
	Tag         string
	PreviousTag string // "" for a first release
	Path        string // the package's folder; "" for the whole repo
	adapter.CommitRange
}

// section is a heading of the notes and the commit types under it.
type section struct {
	title string
	types []string
}

// sections in their order; breaking changes come first and every other
// type goes under the last one.
var sections = []section{
	{title: "Features", types: []string{"feat"}},
	{title: "Bug fixes", types: []string{"fix"}},
	{title: "Performance", types: []string{"perf"}},
	{title: "Reverts", types: []string{"revert"}},
}

const (
	breakingTitle = "Breaking changes"
	otherTitle    = "Other changes"
)

// Markdown writes the notes.
func (r Release) Markdown() string {
	groups := map[string][]Entry{}
	for _, c := range r.Commits {
		e, ok := Parse(c)
		if !ok {
			continue
		}
		groups[title(e)] = append(groups[title(e)], e)
	}
	var b strings.Builder
	titles := []string{breakingTitle}
	for _, s := range sections {
		titles = append(titles, s.title)
	}
	for _, t := range append(titles, otherTitle) {
		if len(groups[t]) == 0 {
			continue
		}
		fmt.Fprintf(&b, "### %s\n\n", t)
		for _, e := range groups[t] {
			b.WriteString("- " + r.line(e) + "\n")
		}
		b.WriteString("\n")
	}
	if b.Len() == 0 {
		b.WriteString(r.nothing() + "\n\n")
	}
	if r.Partial {
		b.WriteString("_These are the newest changes only; the full diff has them all._\n\n")
	}
	b.WriteString(r.links() + "\n")
	return b.String()
}

// title is the section an entry goes under.
func title(e Entry) string {
	if e.Breaking {
		return breakingTitle
	}
	for _, s := range sections {
		for _, t := range s.types {
			if e.Type == t {
				return s.title
			}
		}
	}
	return otherTitle
}

func (r Release) line(e Entry) string {
	var b strings.Builder
	if e.Scope != "" {
		b.WriteString("**" + e.Scope + ":** ")
	}
	b.WriteString(e.Subject)
	if e.PR > 0 {
		fmt.Fprintf(&b, " ([#%d](%s/pull/%d))", e.PR, r.WebURL, e.PR)
	}
	fmt.Fprintf(&b, " ([%s](%s/commit/%s))", short(e.SHA), r.WebURL, e.SHA)
	return b.String()
}

func (r Release) nothing() string {
	if r.Path == "" {
		return "No changes."
	}
	return "No changes in `" + r.Path + "`."
}

// links point at the whole repo's diff of the range and at the history of
// the package's path (GitHub cannot show a diff of one folder).
func (r Release) links() string {
	var parts []string
	if r.PreviousTag != "" {
		parts = append(parts, fmt.Sprintf("[%s...%s](%s/compare/%s...%s)", r.PreviousTag, r.Tag, r.WebURL, r.PreviousTag, r.Tag))
	}
	if r.Path != "" {
		parts = append(parts, fmt.Sprintf("[history of `%s`](%s/commits/%s/%s)", r.Path, r.WebURL, r.Tag, r.Path))
	} else if r.PreviousTag == "" {
		parts = append(parts, fmt.Sprintf("[history](%s/commits/%s)", r.WebURL, r.Tag))
	}
	return "**Full diff:** " + strings.Join(parts, " · ")
}

func short(sha string) string {
	if len(sha) > 7 {
		return sha[:7]
	}
	return sha
}
