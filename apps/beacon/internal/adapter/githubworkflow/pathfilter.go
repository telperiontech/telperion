package githubworkflow

import (
	"regexp"
	"strings"
)

// pathFilter is one of a workflow's filter lists (branches, paths, and their
// -ignore forms) in GitHub's filter pattern syntax: * matches within a path
// segment, ** across segments, ? and + make the preceding character optional
// or repeated, [] is a character class, a leading ! excludes what earlier
// patterns included, and \ escapes. The last pattern that matches decides.
//
// A list (branches, paths) lets through what it matches; an -ignore list
// lets through what it does not. An unset list lets everything through.
type pathFilter struct {
	set      bool
	ignore   bool
	patterns []pattern
}

type pattern struct {
	re      *regexp.Regexp
	exclude bool
}

// newPathFilter compiles a list. A pattern that cannot be compiled matches
// nothing (GitHub refuses such a workflow; it then has no runs to wait for).
func newPathFilter(list []string, ignore bool) pathFilter {
	f := pathFilter{set: list != nil, ignore: ignore}
	for _, s := range list {
		exclude := strings.HasPrefix(s, "!")
		re, err := regexp.Compile("^" + translate(strings.TrimPrefix(s, "!")) + "$")
		if err == nil {
			f.patterns = append(f.patterns, pattern{re: re, exclude: exclude})
		}
	}
	return f
}

// passes reports whether the filter lets name through.
func (f pathFilter) passes(name string) bool {
	return !f.set || f.matches(name) != f.ignore
}

// passesAny reports whether the filter lets any of names through: a push
// that changes those files starts the workflow.
func (f pathFilter) passesAny(names []string) bool {
	for _, n := range names {
		if f.passes(n) {
			return true
		}
	}
	return false
}

// matches: the last pattern that matches name decides.
func (f pathFilter) matches(name string) bool {
	in := false
	for _, p := range f.patterns {
		if p.re.MatchString(name) {
			in = !p.exclude
		}
	}
	return in
}

// translate turns a GitHub filter pattern into a regular expression (without
// anchors). ? and + keep their regexp meaning (on the preceding character).
func translate(p string) string {
	var b strings.Builder
	for i := 0; i < len(p); i++ {
		switch c := p[i]; {
		case c == '\\' && i+1 < len(p):
			i++
			b.WriteString(regexp.QuoteMeta(p[i : i+1]))
		case strings.HasPrefix(p[i:], "**/"):
			b.WriteString("(?:.*/)?")
			i += 2
		case strings.HasPrefix(p[i:], "**"):
			b.WriteString(".*")
			i++
		case c == '*':
			b.WriteString("[^/]*")
		case (c == '?' || c == '+') && i > 0:
			b.WriteByte(c)
		case c == '[':
			end := strings.IndexByte(p[i+1:], ']')
			if end < 0 {
				b.WriteString(`\[`)
				continue
			}
			b.WriteString("[" + p[i+1:i+1+end] + "]")
			i += end + 1
		default:
			b.WriteString(regexp.QuoteMeta(p[i : i+1]))
		}
	}
	return b.String()
}
