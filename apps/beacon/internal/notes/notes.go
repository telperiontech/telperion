// Package notes writes a release's notes from the commits it brings, grouped
// by Conventional Commits type. The format is fixed, so that a changelog
// compiled from the releases reads the same for every version.
package notes

import (
	"fmt"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
)

// Release is what the notes of one release are written from.
type Release struct {
	Tag         string
	PreviousTag string // "" for a first release
	Path        string // the package's folder; "" for the whole repo
	// Package is the package's name: a scope of only this name is not
	// written on its lines (every line of its notes is about it).
	Package string
	// Others are the names of the other packages in the package's repo: a
	// commit whose scope names some of them and not Package is theirs (it
	// only touched Path along the way) and is left out of the notes.
	Others []string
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

// split sorts the commits into the package's own entries and those of other
// packages; commits that are not Conventional Commits are in neither.
func (r Release) split() (own, theirs []Entry) {
	for _, c := range r.Commits {
		e, ok := Parse(c)
		switch {
		case !ok:
		case r.theirs(e):
			theirs = append(theirs, e)
		default:
			own = append(own, e)
		}
	}
	return own, theirs
}

// OnlyTheirs is the commits of other packages when the release has none of
// its own: they touched Path, but their scope leaves this package out, so
// the notes list nothing. Nil when the release has commits of its own or
// none at all.
func (r Release) OnlyTheirs() []Entry {
	if own, theirs := r.split(); len(own) == 0 {
		return theirs
	}
	return nil
}

// Markdown writes the notes.
func (r Release) Markdown() string {
	own, theirs := r.split()
	groups := map[string][]Entry{}
	for _, e := range own {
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
		b.WriteString(r.nothing(len(theirs)) + "\n\n")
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

// theirs reports whether e is a commit of other packages: its scope names
// some of them and not this one.
func (r Release) theirs(e Entry) bool {
	scopes := e.scopes()
	return !slices.ContainsFunc(scopes, r.ours) && slices.ContainsFunc(scopes, r.others)
}

// ours reports whether a scope names this package.
func (r Release) ours(scope string) bool {
	return r.Package != "" && strings.EqualFold(scope, r.Package)
}

// others reports whether a scope names another package of the repo.
func (r Release) others(scope string) bool {
	return slices.ContainsFunc(r.Others, func(o string) bool { return strings.EqualFold(scope, o) })
}

func (r Release) line(e Entry) string {
	var b strings.Builder
	if scopes := e.scopes(); len(scopes) > 0 && (len(scopes) > 1 || !r.ours(scopes[0])) {
		b.WriteString("**" + e.Scope + ":** ")
	}
	b.WriteString(e.Subject)
	if e.PR > 0 {
		fmt.Fprintf(&b, " ([#%d](%s/pull/%d))", e.PR, r.WebURL, e.PR)
	}
	fmt.Fprintf(&b, " ([%s](%s/commit/%s))", short(e.SHA), r.WebURL, e.SHA)
	return b.String()
}

// nothing says that the release brings no changes; theirs counts the
// commits of other packages that were left out.
func (r Release) nothing(theirs int) string {
	switch {
	case theirs > 0 && r.Path == "":
		return "No changes of its own; the commits in the range are other packages'."
	case theirs > 0:
		return "No changes of its own; the commits in `" + r.Path + "` are other packages'."
	case r.Path == "":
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
