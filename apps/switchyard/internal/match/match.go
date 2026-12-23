// Package match says which machine a job belongs to, by the job's labels. It
// is worked out whenever it is read and never stored, so a corrected label in
// the config also corrects the history.
package match

import (
	"slices"
	"strings"
)

// The places a job can have besides a machine's name.
const (
	Hosted  = "hosted"  // a runner of GitHub's
	Unknown = "unknown" // a self-hosted runner that fits none of the machines, or several
	Nowhere = ""        // it never got a runner: skipped, or cancelled while it waited
)

// hostedGroup is the runner group of GitHub's own runners.
const hostedGroup = "GitHub Actions"

// selfHosted is the label every self-hosted runner has, unless it was left out
// on purpose.
const selfHosted = "self-hosted"

// Machine is a declared machine.
type Machine struct {
	Name   string
	Labels []string
	Router bool // runs runner-route's own short jobs, which totals leave out
}

// Machines are the declared machines.
type Machines []Machine

// Job is what a job's place depends on.
type Job struct {
	Labels []string
	Runner string // the runner's name; "" before one took the job
	Group  string // the runner's group
	Ended  bool
}

// Place is where a job runs, ran or waits for: a machine's name, Hosted,
// Unknown or Nowhere. A machine fits when it has all of the job's labels, as
// in GitHub's own matching.
func (ms Machines) Place(j Job) string {
	if j.Runner == "" && j.Ended {
		return Nowhere
	}
	if j.Group == hostedGroup {
		return Hosted
	}
	var fits []string
	for _, m := range ms {
		if len(j.Labels) > 0 && Covers(m.Labels, j.Labels) {
			fits = append(fits, m.Name)
		}
	}
	switch {
	case len(fits) == 1:
		return fits[0]
	case len(fits) > 1, j.Runner != "", Covers(j.Labels, []string{selfHosted}):
		return Unknown
	}
	return Hosted // no runner yet, and nothing says self-hosted
}

// Router says whether a place is a machine that runs runner-route.
func (ms Machines) Router(place string) bool {
	return slices.ContainsFunc(ms, func(m Machine) bool { return m.Router && m.Name == place })
}

// Places are all values of Place that a job with a runner can have: the
// machines, then Hosted and Unknown.
func (ms Machines) Places() []string {
	var names []string
	for _, m := range ms {
		names = append(names, m.Name)
	}
	return append(names, Hosted, Unknown)
}

// Covers says whether labels has every one of want, ignoring case as GitHub does.
func Covers(labels, want []string) bool {
	return !slices.ContainsFunc(want, func(w string) bool {
		return !slices.ContainsFunc(labels, func(l string) bool { return strings.EqualFold(l, w) })
	})
}
