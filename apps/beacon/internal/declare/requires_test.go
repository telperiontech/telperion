package declare

import (
	"context"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

const requiresExample = `
projects:
  - name: app
    repo: example-org/app
    ci: { github-actions: { workflow: "publish-{package}.yml" } }
    requires:
      - github-actions: { workflow: publish-base.yml }
    packages:
      app-api: {}
      app-web:
        requires:
          - github-actions: { workflow: publish-base.yml }
          - github-actions: { workflow: "{package}-assets.yml" }
      app-sdk: { requires: [] }
  - name: other
    repo: example-org/other
    packages:
      lib: {}
`

func requireNames(p catalog.Package) []string {
	var out []string
	for _, q := range p.Requires {
		out = append(out, q.Name())
	}
	return out
}

func TestResolveRequires(t *testing.T) {
	c, err := mustResolve(t, requiresExample).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"app-api": "publish-base.yml",                    // inherited
		"app-web": "publish-base.yml app-web-assets.yml", // its own list replaces the project's
		"app-sdk": "",                                    // [] turns it off
		"lib":     "",                                    // none declared
	}
	for name, w := range want {
		p, _ := c.Package(name)
		if got := strings.Join(requireNames(p), " "); got != w {
			t.Errorf("%s requires %q, want %q", name, got, w)
		}
	}
	if sdk, _ := c.Package("app-sdk"); sdk.Requires != nil {
		t.Errorf("app-sdk requires %#v, want nil", sdk.Requires)
	}
}

func TestResolveRequiresErrors(t *testing.T) {
	cases := map[string]string{
		"unknown key":     `projects: [{name: a, repo: o/r, requires: [{github-actions: {workflow: b.yml, branch: main}}], packages: {x: {}}}]`,
		"unknown kind":    `projects: [{name: a, repo: o/r, requires: [{gitlab: {workflow: b.yml}}], packages: {x: {}}}]`,
		"empty item":      `projects: [{name: a, repo: o/r, requires: [{}], packages: {x: {}}}]`,
		"no workflow":     `projects: [{name: a, repo: o/r, requires: [{github-actions: {}}], packages: {x: {}}}]`,
		"a path":          `projects: [{name: a, repo: o/r, requires: [{github-actions: {workflow: .github/workflows/b.yml}}], packages: {x: {}}}]`,
		"git repo":        `projects: [{name: a, repo: {git: "https://git.example.com/x.git"}, requires: [{github-actions: {workflow: b.yml}}], packages: {x: {}}}]`,
		"own CI workflow": `projects: [{name: a, repo: o/r, ci: {github-actions: {workflow: "{package}.yml"}}, packages: {x: {requires: [{github-actions: {workflow: x.yml}}]}}}]`,
		"twice":           `projects: [{name: a, repo: o/r, requires: [{github-actions: {workflow: b.yml}}, {github-actions: {workflow: b.yml}}], packages: {x: {}}}]`,
		"not a list":      `projects: [{name: a, repo: o/r, requires: {github-actions: {workflow: b.yml}}, packages: {x: {}}}]`,
	}
	for name, src := range cases {
		t.Run(name, func(t *testing.T) {
			f, err := Parse([]byte(src))
			if err == nil {
				_, err = f.Resolve(testEnv())
			}
			if err == nil {
				t.Fatal("accepted")
			}
		})
	}
}

func TestRequiresRoundTrip(t *testing.T) {
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	c, err := mustResolve(t, requiresExample).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Apply(ctx, st, c, false); err != nil {
		t.Fatal(err)
	}
	stored, _ := st.LoadCatalog(ctx)
	if api, _ := stored.Package("app-api"); len(api.Requires) != 1 {
		t.Errorf("stored app-api requires %+v", api.Requires)
	}
	out, err := Export(stored)
	if err != nil {
		t.Fatal(err)
	}
	back, err := mustResolve(t, string(out)).Resolve(testEnv())
	if err != nil {
		t.Fatalf("exported file is invalid: %v\n%s", err, out)
	}
	if d := Diff(stored, back); len(d) != 0 {
		t.Errorf("export | apply changes %v\n%s", d, out)
	}
	if !strings.Contains(string(out), "workflow: app-web-assets.yml") {
		t.Errorf("export lost a requirement:\n%s", out)
	}
}
