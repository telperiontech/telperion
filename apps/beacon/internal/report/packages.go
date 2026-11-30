// Package report writes Beacon's state as short plain text, for a person at a
// terminal (the CLI) and for a model (the MCP tools): a stable order, versions
// and states first, one line per thing.
package report

import (
	"fmt"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/api"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// maxListed bounds the versions, runs and events a package's text lists.
const maxListed = 10

// Overview is every package in one line, stuck gaps first.
func Overview(o api.Overview) string {
	if len(o.Packages) == 0 {
		return "No packages are configured.\n"
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%d package(s), stuck gaps first (at %s):\n", len(o.Packages), o.At.UTC().Format(time.RFC3339))
	for _, p := range o.Packages {
		b.WriteString("- " + PackageLine(p) + "\n")
	}
	return b.String()
}

// PackageLine is a package in one line: its newest version's states, gaps,
// unreleased commits and active run.
func PackageLine(p api.PackageView) string {
	parts := []string{p.Name}
	if p.Latest != nil {
		parts = append(parts, VersionLine(p.Chain, *p.Latest))
	} else {
		parts = append(parts, "no versions yet")
	}
	for _, g := range p.Gaps {
		parts = append(parts, GapLine(g))
	}
	if u := p.Unreleased; u != nil && u.Commits > 0 {
		parts = append(parts, fmt.Sprintf("%d unreleased commits since %s", u.Commits, orNone(u.Tag)))
	}
	if r := p.ActiveRun; r != nil {
		parts = append(parts, fmt.Sprintf("run %d active (%s)", r.ID, r.Title))
	}
	return strings.Join(parts, " | ")
}

// VersionLine is a version's state per stage of the chain, e.g.
// "1.2.0: tagged ok, built ok, published pending, deployed prod missing".
func VersionLine(chain []model.Stage, v model.VersionCells) string {
	stages := make([]string, 0, len(chain))
	for _, st := range chain {
		c := v.Cells[st]
		if st != model.Deployed || len(c.Targets) == 0 {
			stages = append(stages, fmt.Sprintf("%s %s", st, c.State))
			continue
		}
		targets := make([]string, len(c.Targets))
		for i, t := range c.Targets {
			targets[i] = t.Target + " " + string(t.State)
		}
		stages = append(stages, "deployed "+strings.Join(targets, " / "))
	}
	return v.Version + ": " + strings.Join(stages, ", ")
}

// GapLine is a gap between two stages of a version.
func GapLine(g model.Gap) string {
	s := fmt.Sprintf("gap %s %s→%s %s since %s", g.Version, g.From, g.To, g.State, g.Since.UTC().Format(time.RFC3339))
	if g.Stuck {
		s += " (stuck)"
	}
	return s
}

// Package is a package with its versions, runs and events.
func Package(d api.PackageDetail) string {
	var b strings.Builder
	b.WriteString(PackageLine(d.PackageView) + "\n")
	fmt.Fprintf(&b, "chain: %s", joinStages(d.Chain))
	if len(d.Targets) > 0 {
		b.WriteString("; targets: " + strings.Join(d.Targets, ", "))
	}
	b.WriteString("\n")
	if a := d.Actions; a.Release || len(a.Deploy) > 0 || a.Rerun {
		fmt.Fprintf(&b, "Beacon can: release %t, deploy to [%s], rerun failed CI %t\n", a.Release, strings.Join(a.Deploy, ", "), a.Rerun)
	}
	section(&b, "Versions, newest first", len(d.Versions), func(i int) string { return VersionLine(d.Chain, d.Versions[i]) })
	section(&b, "Runs", len(d.Runs), func(i int) string { return RunLine(d.Runs[i]) })
	section(&b, "Events, newest first", len(d.Events), func(i int) string {
		e := d.Events[i]
		where := string(e.Stage)
		if e.Target != "" {
			where += " " + e.Target
		}
		line := fmt.Sprintf("%s %s %s %s", e.At.UTC().Format(time.RFC3339), e.Version, where, e.State)
		if e.Detail != "" {
			line += ": " + e.Detail
		}
		return line
	})
	return b.String()
}

// section lists up to maxListed lines under a heading.
func section(b *strings.Builder, title string, n int, line func(int) string) {
	if n == 0 {
		return
	}
	fmt.Fprintf(b, "\n%s:\n", title)
	for i := range min(n, maxListed) {
		b.WriteString("- " + line(i) + "\n")
	}
	if n > maxListed {
		fmt.Fprintf(b, "(%d more)\n", n-maxListed)
	}
}

func joinStages(chain []model.Stage) string {
	s := make([]string, len(chain))
	for i, st := range chain {
		s[i] = string(st)
	}
	return strings.Join(s, " → ")
}

func orNone(tag string) string {
	if tag == "" {
		return "the start (no tag yet)"
	}
	return tag
}
