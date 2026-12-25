package machines

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
)

// Group is a set of a machine's runners with one image and one label.
type Group struct {
	Name   string   `json:"name"`
	Label  string   `json:"label"`
	Offers []string `json:"offers"` // what its jobs find: "linux", "android"
	Busy   int      `json:"busy"`
	// Limit is how many jobs it runs at a time; 0: as many as the machine.
	Limit  int      `json:"limit,omitempty"`
	Serves []Served `json:"serves"`
}

// Served is an organization ("your-org") or a repository ("alice/app") whose
// jobs a group takes, and whether it could take one now.
type Served struct {
	Scope string `json:"scope"`
	Ready bool   `json:"ready"`
}

// What a report may claim about its groups.
const (
	maxGroups  = 16
	maxNames   = 32 // offers and scopes of a group
	maxNameLen = 100
)

var (
	validOffer = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]*$`)
	validLabel = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]*$`)
	validScope = regexp.MustCompile(`^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)?$`)
)

// ValidateGroups names every problem of a machine's groups.
func ValidateGroups(groups []Group) error {
	var errs []error
	if len(groups) > maxGroups {
		errs = append(errs, fmt.Errorf("groups: at most %d", maxGroups))
	}
	names, labels := map[string]bool{}, map[string]bool{}
	for _, g := range groups {
		problem := func(format string, args ...any) {
			errs = append(errs, fmt.Errorf("groups.%.40q: %s", g.Name, fmt.Sprintf(format, args...)))
		}
		one := func(what, value string, valid *regexp.Regexp) {
			if len(value) > maxNameLen || !valid.MatchString(value) {
				problem("%s: %.40q is not a name", what, value)
			}
		}
		one("name", g.Name, validOffer)
		one("label", g.Label, validLabel)
		if label := strings.ToLower(g.Label); names[g.Name] || labels[label] {
			problem("its name or label is taken by another group")
		}
		names[g.Name], labels[strings.ToLower(g.Label)] = true, true
		if len(g.Offers) == 0 || len(g.Offers) > maxNames {
			problem("offers: 1 to %d names", maxNames)
		}
		for _, o := range g.Offers {
			one("offers", o, validOffer)
		}
		if len(g.Serves) == 0 || len(g.Serves) > maxNames {
			problem("1 to %d scale sets", maxNames)
		}
		for _, s := range g.Serves {
			one("scope", s.Scope, validScope)
		}
		if g.Busy < 0 || g.Busy > maxSlots || g.Limit < 0 || g.Limit > maxSlots {
			problem("busy and limit: 0 to %d", maxSlots)
		}
	}
	return errors.Join(errs...)
}

// Status is the JSON runner-route reads; the only contract between the two.
type Status struct {
	Time     int64 `json:"time"` // when the report was received, or measured; unix seconds
	Power    Power `json:"power"`
	Busy     int   `json:"busy"`
	Capacity int   `json:"capacity"`
	// Groups is nil, and left out, when the agent reports none. It is empty when
	// it does but none may be used: then the machine offers nothing.
	Groups []StatusGroup `json:"groups,omitzero"`
}

// StatusGroup is a Group with the labels a job asks for in runs-on.
type StatusGroup struct {
	Name   string   `json:"name"`
	Labels []string `json:"labels"`
	Offers []string `json:"offers"`
	Busy   int      `json:"busy"`
	Limit  int      `json:"limit,omitempty"`
	Serves []Served `json:"serves"`
}

// Status is the report in the form runner-route reads, with the groups whose
// label may be used.
func (r Report) Status(at time.Time, usable func(label string) bool) Status {
	s := Status{Time: at.Unix(), Power: r.Power, Busy: r.Busy, Capacity: r.Capacity}
	if r.Groups == nil {
		return s
	}
	s.Groups = []StatusGroup{}
	for _, g := range r.Groups {
		if usable(g.Label) {
			s.Groups = append(s.Groups, StatusGroup{
				Name: g.Name, Labels: []string{"self-hosted", g.Label}, Offers: g.Offers, Busy: g.Busy, Limit: g.Limit, Serves: g.Serves,
			})
		}
	}
	return s
}

// GroupView is a group as the UI shows it.
type GroupView struct {
	Group
	// Refused: the label is not one this machine may report (match.Machines.Owns),
	// so runner-route never hears of the group.
	Refused bool `json:"refused,omitempty"`
}
