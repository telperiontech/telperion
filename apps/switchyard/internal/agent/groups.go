package agent

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"go.yaml.in/yaml/v3"
)

// groupsFile is the machine's declaration of what it offers (SWITCHYARD_GROUPS).
type groupsFile struct {
	Groups map[string]groupFile `yaml:"groups"`
}

type groupFile struct {
	Label  string   `yaml:"label"`
	Offers []string `yaml:"offers"`
	Limit  *int     `yaml:"limit"`
	// ScaleSets are the autoscaler's names of its runners, and the organization
	// or repository each is registered at.
	ScaleSets map[string]string `yaml:"scale_sets"`
}

// Groups are the machine's groups as declared.
type Groups []declared

// declared is a group whose runners are not looked at yet.
type declared struct {
	group     machines.Group    // without what changes: busy and ready
	scaleSets map[string]string // name → scope
}

// maxReport is the most a server takes in one report, since the first version.
const maxReport = 4096

// ParseGroups reads a declaration. Its error holds one line per problem.
func ParseGroups(b []byte) (Groups, error) {
	var f groupsFile
	dec := yaml.NewDecoder(bytes.NewReader(b))
	dec.KnownFields(true) // a misspelt key is a mistake, not a default
	if err := dec.Decode(&f); err != nil {
		return nil, err
	}
	if len(f.Groups) == 0 {
		return nil, errors.New("groups: list at least one")
	}
	var groups Groups
	var errs []error
	owner := map[string]string{} // scale set → group
	for _, name := range slices.Sorted(maps.Keys(f.Groups)) {
		g := f.Groups[name]
		d := declared{group: machines.Group{Name: name, Label: g.Label, Offers: g.Offers}, scaleSets: g.ScaleSets}
		if g.Limit != nil {
			if d.group.Limit = *g.Limit; d.group.Limit < 1 {
				errs = append(errs, fmt.Errorf("groups.%q: limit: at least 1, or leave it out", name))
			}
		}
		for _, set := range slices.Sorted(maps.Keys(g.ScaleSets)) {
			if other, taken := owner[set]; taken {
				errs = append(errs, fmt.Errorf("groups.%q: scale set %q is in groups.%q too", name, set, other))
			}
			owner[set] = name
		}
		groups = append(groups, d)
	}
	now, _ := groups.now(nil)
	errs = append(errs, machines.ValidateGroups(now))
	// The largest report these groups can make: every number at its longest.
	for i := range now {
		now[i].Busy = 9999
	}
	largest, err := json.Marshal(machines.Report{Power: machines.Unknown, Busy: 9999, Capacity: 9999, Version: strings.Repeat("v", 64), Groups: now})
	if err != nil || len(largest) > maxReport {
		errs = append(errs, fmt.Errorf("groups: a report would have %d bytes, more than the %d a server takes", len(largest), maxReport))
	}
	return groups, errors.Join(errs...)
}

// now are the groups with what the autoscaler says of their scale sets, and
// the scale sets it does not know. Nothing is ready when it does not answer
// (sets is nil), but what the machine offers does not depend on that.
func (gs Groups) now(sets map[string]ScaleSet) ([]machines.Group, error) {
	var groups []machines.Group
	var unknown []string
	for _, d := range gs {
		g := d.group
		serves := map[string]bool{}
		for _, name := range slices.Sorted(maps.Keys(d.scaleSets)) {
			set, known := sets[name]
			if !known {
				unknown = append(unknown, name)
			}
			g.Busy += set.Busy
			serves[d.scaleSets[name]] = serves[d.scaleSets[name]] || set.Ready
		}
		for _, scope := range slices.Sorted(maps.Keys(serves)) {
			g.Serves = append(g.Serves, machines.Served{Scope: scope, Ready: serves[scope]})
		}
		groups = append(groups, g)
	}
	if sets != nil && len(unknown) > 0 {
		return groups, fmt.Errorf("the autoscaler has no scale set %s", strings.Join(unknown, ", "))
	}
	return groups, nil
}
