package access

import (
	"fmt"
	"path"
	"slices"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Step is what a policy checks of one step of a run: what it does, to which
// package and target, and whether it makes a major version change.
type Step struct {
	Type    model.StepType
	Package string
	Target  string
	Major   bool
}

// Refusals lists why the policy does not let a caller act on a run of these
// steps, started from recipe ("" for an action or an ad-hoc plan); empty
// when it does. The steps are the ones the run really has (its preview), so a
// recipe cannot reach what the policy does not.
func (p Policy) Refusals(recipe string, steps []Step) []string {
	var out []string
	if recipe != "" && len(p.Recipes) > 0 && !slices.Contains(p.Recipes, recipe) {
		out = append(out, fmt.Sprintf("the token may not start recipe %q", recipe))
	}
	for _, s := range steps {
		switch {
		case s.Major && !p.Has(Major):
			out = append(out, fmt.Sprintf("%s %s makes a major version change; that needs the major scope", s.Type, s.Package))
		case len(p.Kinds) > 0 && !slices.Contains(p.Kinds, s.Type):
			out = append(out, fmt.Sprintf("the token may not start %s steps (%s)", s.Type, s.Package))
		case !p.allowsPackage(s.Package):
			out = append(out, fmt.Sprintf("the token may not act on package %q", s.Package))
		case s.Target != "" && len(p.Targets) > 0 && !slices.Contains(p.Targets, s.Target):
			out = append(out, fmt.Sprintf("the token may not deploy to %q (%s)", s.Target, s.Package))
		}
	}
	return out
}

// allowsPackage matches a package against the package limit (names or globs).
func (p Policy) allowsPackage(name string) bool {
	if len(p.Packages) == 0 {
		return true
	}
	return slices.ContainsFunc(p.Packages, func(g string) bool {
		ok, err := path.Match(g, name)
		return err == nil && ok
	})
}
