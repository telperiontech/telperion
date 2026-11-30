package declare

import (
	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// AutomationFile is the automation API's part of the file.
type AutomationFile struct {
	Tokens []TokenFile `yaml:"tokens"`
}

// TokenFile is an API token: its value is referenced, its permissions are
// written out. A token that names recipes, kinds or targets needs start.
type TokenFile struct {
	Name      string   `yaml:"name"`
	TokenEnv  string   `yaml:"token_env,omitempty"`
	TokenFile string   `yaml:"token_file,omitempty"`
	Scopes    []string `yaml:"scopes"`
	Packages  []string `yaml:"packages,omitempty"` // names or globs; default every package
	Recipes   []string `yaml:"recipes,omitempty"`  // the recipes it may start; default every recipe
	Kinds     []string `yaml:"kinds,omitempty"`    // release, update-deps, deploy, rerun; default all
	Targets   []string `yaml:"targets,omitempty"`  // the targets it may deploy to; default all
}

func (t TokenFile) policy() access.Policy {
	return access.Policy{
		Scopes: convert[access.Scope](t.Scopes), Packages: t.Packages, Recipes: t.Recipes,
		Kinds: convert[model.StepType](t.Kinds), Targets: t.Targets,
	}.Normalized()
}

// tokens resolves the tokens; their references to the catalog are checked by
// tokenPolicies once packages and recipes are known.
func (r *resolver) tokens(f *AutomationFile) []catalog.APIToken {
	if f == nil {
		return nil
	}
	out := make([]catalog.APIToken, 0, len(f.Tokens))
	seen := map[string]bool{}
	for _, t := range f.Tokens {
		p := "automation.tokens." + t.Name
		r.name(p, t.Name)
		if seen[t.Name] {
			r.fail(p, "duplicate token name")
		}
		seen[t.Name] = true
		out = append(out, catalog.APIToken{
			Name: t.Name, Token: r.secret(p+".token", t.TokenEnv, t.TokenFile, true), Policy: t.policy(),
		})
	}
	return out
}

// tokenPolicies checks the tokens' policies against the catalog.
func (r *resolver) tokenPolicies(c catalog.Catalog) {
	for _, t := range c.Tokens {
		for _, problem := range c.PolicyProblems(t.Policy) {
			r.fail("automation.tokens."+t.Name, "%s", problem)
		}
	}
}

func exportTokens(tokens []catalog.APIToken) *AutomationFile {
	if len(tokens) == 0 {
		return nil
	}
	f := &AutomationFile{}
	for _, t := range tokens {
		f.Tokens = append(f.Tokens, TokenFile{
			Name: t.Name, TokenEnv: t.Token.Env, TokenFile: t.Token.File,
			Scopes: convert[string](t.Policy.Scopes), Packages: t.Policy.Packages, Recipes: t.Policy.Recipes,
			Kinds: convert[string](t.Policy.Kinds), Targets: t.Policy.Targets,
		})
	}
	return f
}

func convert[T, F ~string](in []F) []T {
	if in == nil {
		return nil
	}
	out := make([]T, len(in))
	for i, v := range in {
		out[i] = T(v)
	}
	return out
}
