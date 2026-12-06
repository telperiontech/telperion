package declare

import (
	"fmt"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// requires resolves a package's prerequisite workflows: its own list
// replaces the project's (absent: inherited; []: none). Each is a workflow
// file of the package's GitHub repo, named once, other than its own CI
// workflow.
func (r *resolver) requires(path string, p ProjectFile, f PackageFile, pkg catalog.Package) []catalog.Requirement {
	list, at := p.Requires, "projects."+p.Name+".requires"
	if f.Requires != nil {
		list, at = f.Requires, path+".requires"
	}
	if list == nil {
		return nil
	}
	var out []catalog.Requirement
	for i, q := range *list {
		item := fmt.Sprintf("%s[%d]", at, i)
		if q.GitHubActions == nil {
			r.fail(item, "needs github-actions: {workflow: <file name>}")
			continue
		}
		if pkg.Repo.GitHub == "" {
			r.fail(item, "github-actions needs a GitHub repo")
		}
		wf := strings.ReplaceAll(q.GitHubActions.Workflow, "{package}", pkg.Name)
		switch {
		case wf == "" || strings.Contains(wf, "/"):
			r.fail(item+".github-actions.workflow", "must be a workflow file name, e.g. publish-base.yml")
		case pkg.CI != nil && pkg.CI.GitHubActions != nil && pkg.CI.GitHubActions.Workflow == wf:
			r.fail(item+".github-actions.workflow", "%s is the CI workflow of package %s itself", wf, pkg.Name)
		case slices.ContainsFunc(out, func(o catalog.Requirement) bool { return o.Name() == wf }):
			r.fail(item+".github-actions.workflow", "%s is listed twice (for package %s)", wf, pkg.Name)
		}
		out = append(out, catalog.Requirement{GitHubActions: &catalog.GitHubActions{Workflow: wf}})
	}
	return out
}
