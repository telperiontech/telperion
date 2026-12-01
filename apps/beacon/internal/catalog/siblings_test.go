package catalog

import (
	"slices"
	"testing"
)

func TestSiblingsAreTheOtherPackagesOfTheRepo(t *testing.T) {
	libs, apps := Repo{URL: "https://github.example.com/acme/libs.git"}, Repo{URL: "https://github.example.com/acme/apps.git"}
	c := Catalog{Packages: []Package{{Name: "a", Repo: libs}, {Name: "b", Repo: libs}, {Name: "web", Repo: apps}, {Name: "c", Repo: libs}}}
	if got := c.Siblings(c.Packages[1]); !slices.Equal(got, []string{"a", "c"}) {
		t.Errorf("Siblings(b) = %v, want [a c]", got)
	}
}
