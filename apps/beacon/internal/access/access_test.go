package access

import (
	"reflect"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestProblems(t *testing.T) {
	ok := Policy{Scopes: []Scope{Read, Start}, Packages: []string{"ng-*", "js-utils"}, Kinds: []model.StepType{model.StepRelease}}
	if p := ok.Problems(); len(p) != 0 {
		t.Fatalf("valid policy: %v", p)
	}
	for name, p := range map[string]Policy{
		"no scope":        {},
		"unknown scope":   {Scopes: []Scope{"admin"}},
		"unknown kind":    {Scopes: []Scope{Start}, Kinds: []model.StepType{"build"}},
		"bad glob":        {Scopes: []Scope{Read}, Packages: []string{"ng-["}},
		"limit, no start": {Scopes: []Scope{Read}, Targets: []string{"prod"}},
	} {
		if len(p.Problems()) == 0 {
			t.Errorf("%s: no problem found", name)
		}
	}
}

func TestNormalized(t *testing.T) {
	got := Policy{Scopes: []Scope{Start, Read, Start}, Packages: []string{}}.Normalized()
	want := Policy{Scopes: []Scope{Read, Start}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v", got)
	}
}

func TestIsPattern(t *testing.T) {
	if IsPattern("js-utils") || !IsPattern("ng-*") || !IsPattern("a?") {
		t.Fatal("IsPattern")
	}
}

func TestRefusals(t *testing.T) {
	release := func(pkg string, major bool) Step { return Step{Type: model.StepRelease, Package: pkg, Major: major} }
	deploy := func(pkg, target string) Step { return Step{Type: model.StepDeploy, Package: pkg, Target: target} }
	limited := Policy{
		Scopes:   []Scope{Start},
		Packages: []string{"js-utils", "ng-*"},
		Recipes:  []string{"libs"},
		Kinds:    []model.StepType{model.StepRelease, model.StepDeploy},
		Targets:  []string{"staging"},
	}
	for name, tc := range map[string]struct {
		policy  Policy
		recipe  string
		steps   []Step
		refused int
	}{
		"no limits":          {Policy{Scopes: []Scope{Start}}, "any", []Step{release("x", false), deploy("x", "prod")}, 0},
		"within limits":      {limited, "libs", []Step{release("js-utils", false), release("ng-pack", false), deploy("ng-pack", "staging")}, 0},
		"other recipe":       {limited, "apps", []Step{release("js-utils", false)}, 1},
		"other package":      {limited, "", []Step{release("site", false)}, 1},
		"glob is not prefix": {limited, "", []Step{release("ang-x", false)}, 1},
		"other kind":         {limited, "", []Step{{Type: model.StepUpdateDeps, Package: "ng-pack"}}, 1},
		"other target":       {limited, "", []Step{deploy("ng-pack", "prod")}, 1},
		"major":              {limited, "", []Step{release("js-utils", true)}, 1},
		"major with scope":   {Policy{Scopes: []Scope{Start, Major}}, "", []Step{release("js-utils", true)}, 0},
		"one per step":       {limited, "apps", []Step{release("site", false), deploy("ng-pack", "prod")}, 3},
	} {
		if got := tc.policy.Refusals(tc.recipe, tc.steps); len(got) != tc.refused {
			t.Errorf("%s: %v", name, got)
		}
	}
}
