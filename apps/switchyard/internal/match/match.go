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

	own []string // the labels no other machine has (New)
}

// Machines are the declared machines.
type Machines []Machine

// New returns the machines with the labels that are each one's own: those no
// other machine has, except "self-hosted". A machine's groups may be called by
// an own label, or by one followed by "-" and more ("desktop-box-android").
func New(ms []Machine) Machines {
	out := slices.Clone(ms)
	for i, m := range out {
		out[i].own = slices.DeleteFunc(slices.Clone(m.Labels), func(label string) bool {
			return strings.EqualFold(label, selfHosted) || slices.ContainsFunc(ms, func(o Machine) bool {
				return o.Name != m.Name && Covers(o.Labels, []string{label})
			})
		})
	}
	return out
}

// Owns says whether a label is the machine's own, or one of its groups'.
func (ms Machines) Owns(machine, label string) bool {
	return slices.ContainsFunc(ms, func(m Machine) bool { return m.Name == machine && m.owns(label) })
}

func (m Machine) owns(label string) bool {
	return slices.ContainsFunc(m.own, func(own string) bool { return strings.EqualFold(own, label) || Extends(label, own) })
}

// has says whether the machine can have a runner with all of a job's labels.
func (m Machine) has(labels []string) bool {
	return !slices.ContainsFunc(labels, func(l string) bool { return !Covers(m.Labels, []string{l}) && !m.owns(l) })
}

// Extends says whether label is own followed by "-" and more, ignoring case.
func Extends(label, own string) bool {
	return len(label) > len(own)+1 && strings.EqualFold(label[:len(own)+1], own+"-")
}

// Overlap is a pair of machines of which one could report a label of the other's.
type Overlap struct{ Machine, Label, Other, Longer string }

// Overlaps are the own labels that begin with another machine's own label and "-".
func (ms Machines) Overlaps() []Overlap {
	var found []Overlap
	for _, a := range ms {
		for _, b := range ms {
			for _, short := range a.own {
				for _, long := range b.own {
					if a.Name != b.Name && Extends(long, short) {
						found = append(found, Overlap{Machine: a.Name, Label: short, Other: b.Name, Longer: long})
					}
				}
			}
		}
	}
	return found
}

// Job is what a job's place depends on.
type Job struct {
	Labels []string
	Runner string // the runner's name; "" before one took the job
	Group  string // the runner's group
	Ended  bool
}

// Place is where a job runs, ran or waits for: a machine's name, Hosted,
// Unknown or Nowhere. A machine fits when it has all of the job's labels, as
// in GitHub's own matching. A group's label counts by its beginning, whether the
// machine reports the group now or not, so old jobs keep their machine.
func (ms Machines) Place(j Job) string {
	if j.Runner == "" && j.Ended {
		return Nowhere
	}
	if j.Group == hostedGroup {
		return Hosted
	}
	var fits []string
	for _, m := range ms {
		if len(j.Labels) > 0 && m.has(j.Labels) {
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
