package changelog

import (
	"fmt"
	"strings"
)

// entryLevel is the heading level of an entry; the headings of its body go
// below it.
const entryLevel = 2

// Markdown writes the changelog as one document.
func (c Changelog) Markdown() string {
	var b strings.Builder
	fmt.Fprintf(&b, "# Changelog of %s\n\n", c.Package)
	if len(c.Entries) == 0 {
		note := c.Note
		if note == "" {
			note = "No releases yet."
		}
		b.WriteString(note + "\n")
		return b.String()
	}
	for _, e := range c.Entries {
		fmt.Fprintf(&b, "%s [%s](%s) (%s)", strings.Repeat("#", entryLevel), e.Version, e.URL, e.Date.Format("2006-01-02"))
		if e.Prerelease {
			b.WriteString(" (pre-release)")
		}
		b.WriteString("\n\n")
		if body := demote(e.Body, entryLevel+1); body != "" {
			b.WriteString(body + "\n\n")
		}
	}
	return b.String()
}

// demote moves a body's headings down so that its highest one is at level
// top: a release's "## What's Changed" goes below the entry's own heading.
// Fenced code is left as it is.
func demote(body string, top int) string {
	lines := strings.Split(strings.TrimSpace(strings.ReplaceAll(body, "\r\n", "\n")), "\n")
	highest := 0
	eachHeading(lines, func(_ int, level int) {
		if highest == 0 || level < highest {
			highest = level
		}
	})
	if shift := top - highest; highest > 0 && shift > 0 {
		eachHeading(lines, func(i int, level int) {
			lines[i] = strings.Repeat("#", min(level+shift, 6)) + lines[i][level:]
		})
	}
	return strings.Join(lines, "\n")
}

// eachHeading calls f with the index and level of each ATX heading outside
// fenced code.
func eachHeading(lines []string, f func(i, level int)) {
	fenced := false
	for i, l := range lines {
		if strings.HasPrefix(strings.TrimSpace(l), "```") || strings.HasPrefix(strings.TrimSpace(l), "~~~") {
			fenced = !fenced
			continue
		}
		if level := headingLevel(l); !fenced && level > 0 {
			f(i, level)
		}
	}
}

// headingLevel is the level of an ATX heading line ("## x"), 0 for another
// line.
func headingLevel(l string) int {
	n := len(l) - len(strings.TrimLeft(l, "#"))
	if n < 1 || n > 6 || (len(l) > n && l[n] != ' ' && l[n] != '\t') {
		return 0
	}
	return n
}
