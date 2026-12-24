package report

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
)

// Runs is runs one line each.
func Runs(rs []model.Run) string {
	if len(rs) == 0 {
		return "No runs yet.\n"
	}
	var b strings.Builder
	for _, r := range rs {
		b.WriteString("- " + RunLine(r) + "\n")
	}
	return b.String()
}

// RunLine is a run in one line: id, state, title, who started it and when.
func RunLine(r model.Run) string {
	s := fmt.Sprintf("run %d %s: %s (by %s via %s, %s", r.ID, r.State, r.Title, r.Actor, r.Source, r.Created.UTC().Format(time.RFC3339))
	if !r.Finished.IsZero() {
		s += ", finished " + r.Finished.UTC().Format(time.RFC3339)
	}
	return s + ")"
}

// Run is a run with its steps.
func Run(r model.Run) string {
	var b strings.Builder
	b.WriteString(RunLine(r) + "\n")
	if r.Recipe != "" {
		b.WriteString("recipe: " + r.Recipe + "\n")
	}
	b.WriteString("\nSteps:\n")
	for _, st := range r.Steps {
		b.WriteString("- " + StepLine(st) + "\n")
	}
	return b.String()
}

// Progress is a running run in short: its line, how many steps are done, and
// the steps under way or failed.
func Progress(r model.Run) string {
	var b strings.Builder
	done := 0
	for _, st := range r.Steps {
		switch st.State {
		case model.StepDone:
			done++
		case model.StepTriggering, model.StepRunning, model.StepPaused, model.StepBlocked, model.StepFailed:
			b.WriteString("- " + StepLine(st) + "\n")
		}
	}
	return fmt.Sprintf("%s\n%d of %d steps done\n%s", RunLine(r), done, len(r.Steps), b.String())
}

// StepLine is a step: key, state, what it does, and its detail and link.
func StepLine(st model.Step) string {
	s := fmt.Sprintf("%s [%s] %s %s", st.Key, st.State, st.Type, st.Package)
	switch {
	case st.Version != "" && st.From != "":
		s += fmt.Sprintf(" %s → %s", st.From, st.Version)
	case st.Version != "":
		s += " " + st.Version
	case st.Bump != "":
		s += " (" + st.Bump + ")"
	}
	if st.Target != "" {
		s += " on " + st.Target
	}
	if len(st.Needs) > 0 {
		s += " after " + strings.Join(st.Needs, ", ")
	}
	if st.Adopted {
		s += " (existed already)"
	}
	if st.Detail != "" {
		s += ": " + st.Detail
	}
	if st.URL != "" {
		s += " " + st.URL
	}
	return s
}

// PreviewOf reads the preview in an answer (a start that did not start).
func PreviewOf(raw json.RawMessage) (plan.Preview, bool) {
	var p plan.Preview
	if len(raw) == 0 || json.Unmarshal(raw, &p) != nil || p.Fingerprint == "" {
		return p, false
	}
	return p, true
}

// Preview is a preview as the person should see it before a start.
func Preview(p plan.Preview, refusals []string) string {
	var b strings.Builder
	if p.Title != "" {
		b.WriteString(p.Title + "\n")
	}
	for _, st := range p.Steps {
		line := "- " + st.Action
		if st.Major {
			line += " (MAJOR version)"
		}
		if len(st.Waits) > 0 {
			line += "; waits for " + strings.Join(st.Waits, ", ")
		}
		b.WriteString(line + "\n")
		for _, c := range st.Requires {
			b.WriteString("  " + CheckLine(c) + "\n")
		}
	}
	list := func(title string, items []string) {
		if len(items) > 0 {
			b.WriteString("\n" + title + ":\n- " + strings.Join(items, "\n- ") + "\n")
		}
	}
	for _, st := range p.Steps {
		if st.Notes != "" {
			fmt.Fprintf(&b, "\nRelease notes of %s:\n%s", st.Key, strings.TrimRight(st.Notes, "\n")+"\n")
		}
	}
	list("Errors (it cannot start)", p.Errors)
	list("Warnings", p.Warnings)
	list("This token may not start it", refusals)
	if p.Major {
		b.WriteString("\nIt changes a major version: say so to the person.\n")
	}
	fmt.Fprintf(&b, "\nfingerprint: %s\n", p.Fingerprint)
	return strings.TrimLeft(b.String(), "\n")
}

// CheckLine is a step's prerequisite workflow check, in every state:
// "requires publish-base.yml: ok (no changes to its paths since 1a1cdcc)".
func CheckLine(c model.Check) string {
	s := fmt.Sprintf("requires %s: %s", c.Workflow, c.State)
	if c.Detail != "" {
		s += " (" + c.Detail + ")"
	}
	if c.URL != "" {
		s += " " + c.URL
	}
	return s
}

// Recipes is the recipes with their steps.
func Recipes(rs []model.Plan) string {
	if len(rs) == 0 {
		return "No recipes.\n"
	}
	var b strings.Builder
	for _, r := range rs {
		b.WriteString(r.Name)
		if r.Managed {
			b.WriteString(" (from the config file)")
		}
		if r.FailFast {
			b.WriteString(" (fail fast)")
		}
		b.WriteString(":\n")
		for _, st := range r.Steps {
			line := fmt.Sprintf("  - %s: %s %s", st.Key, st.Type, st.Package)
			for _, v := range []string{st.Bump, st.Version, st.Target} {
				if v != "" {
					line += " " + v
				}
			}
			if len(st.Needs) > 0 {
				line += " after " + strings.Join(st.Needs, ", ")
			}
			b.WriteString(line + "\n")
		}
	}
	return b.String()
}
