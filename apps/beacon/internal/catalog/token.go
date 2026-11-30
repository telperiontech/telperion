package catalog

import (
	"fmt"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
)

// APIToken is an API token declared in the config file: its value is
// referenced, never stored. Tokens created in the UI live in the store.
type APIToken struct {
	Name   string        `json:"name"`
	Token  SecretRef     `json:"token"`
	Policy access.Policy `json:"policy"`
}

// TokenNamed finds a config token by name.
func (c Catalog) TokenNamed(name string) (APIToken, bool) {
	for _, t := range c.Tokens {
		if t.Name == name {
			return t, true
		}
	}
	return APIToken{}, false
}

// PolicyProblems lists what is wrong with a policy: its own problems and the
// packages, recipes and targets it names that the catalog does not have.
// Package patterns may match nothing yet.
func (c Catalog) PolicyProblems(p access.Policy) []string {
	out := p.Problems()
	for _, name := range p.Packages {
		if _, ok := c.Package(name); !ok && !access.IsPattern(name) {
			out = append(out, fmt.Sprintf("unknown package %q", name))
		}
	}
	for _, name := range p.Recipes {
		if _, ok := c.Recipe(name); !ok {
			out = append(out, fmt.Sprintf("unknown recipe %q", name))
		}
	}
	for _, name := range p.Targets {
		if _, ok := c.Target(name); !ok {
			out = append(out, fmt.Sprintf("unknown target %q", name))
		}
	}
	return out
}
