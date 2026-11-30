// Package access is what an automation caller (an API token) may do: scopes,
// and limits on the packages, recipes, kinds of step and targets it reaches.
package access

import (
	"fmt"
	"path"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Scope is one kind of permission.
type Scope string

const (
	Read    Scope = "read"    // overview, packages, changelogs, runs, recipes, status
	Logs    Scope = "logs"    // step logs (CI jobs, deployments)
	Start   Scope = "start"   // preview and start actions, recipes and plans
	Major   Scope = "major"   // start runs that make a major version change
	Control Scope = "control" // cancel and resume runs
	Recipes Scope = "recipes" // save and delete UI recipes
)

// Scopes are all scopes, in the order the UI lists them.
var Scopes = []Scope{Read, Logs, Start, Major, Control, Recipes}

// Kinds are the kinds of step a policy can limit a caller to.
var Kinds = []model.StepType{model.StepRelease, model.StepUpdateDeps, model.StepDeploy, model.StepRerun}

// Policy is a caller's scopes and limits. An empty limit does not limit.
type Policy struct {
	Scopes   []Scope          `json:"scopes"`
	Packages []string         `json:"packages,omitempty"` // names or globs (ng-*)
	Recipes  []string         `json:"recipes,omitempty"`
	Kinds    []model.StepType `json:"kinds,omitempty"`
	Targets  []string         `json:"targets,omitempty"`
}

// Has reports whether the policy grants s.
func (p Policy) Has(s Scope) bool { return slices.Contains(p.Scopes, s) }

// Problems lists what is wrong with the policy on its own: no scope, unknown
// scopes or kinds, malformed globs, limits without the scope they limit.
// References to the catalog are checked by catalog.Catalog.PolicyProblems.
func (p Policy) Problems() []string {
	var out []string
	if len(p.Scopes) == 0 {
		out = append(out, "grant at least one scope")
	}
	for _, s := range p.Scopes {
		if !slices.Contains(Scopes, s) {
			out = append(out, fmt.Sprintf("unknown scope %q", s))
		}
	}
	for _, k := range p.Kinds {
		if !slices.Contains(Kinds, k) {
			out = append(out, fmt.Sprintf("unknown kind %q", k))
		}
	}
	for _, g := range p.Packages {
		if _, err := path.Match(g, ""); err != nil {
			out = append(out, fmt.Sprintf("package pattern %q is malformed", g))
		}
	}
	if (len(p.Recipes) > 0 || len(p.Kinds) > 0 || len(p.Targets) > 0) && !p.Has(Start) {
		out = append(out, "recipes, kinds and targets limit what a token starts; grant start or leave them out")
	}
	return out
}

// IsPattern reports whether a package limit is a glob rather than a name.
func IsPattern(s string) bool { return strings.ContainsAny(s, "*?[") }

// Normalized sorts the policy's lists and drops duplicates, so equal policies
// compare and store equal.
func (p Policy) Normalized() Policy {
	return Policy{
		Scopes: compact(p.Scopes), Packages: compact(p.Packages), Recipes: compact(p.Recipes),
		Kinds: compact(p.Kinds), Targets: compact(p.Targets),
	}
}

func compact[T ~string](s []T) []T {
	if len(s) == 0 {
		return nil
	}
	out := slices.Clone(s)
	slices.Sort(out)
	return slices.Compact(out)
}
