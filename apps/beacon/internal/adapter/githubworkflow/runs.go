package githubworkflow

import (
	"context"
	"net/url"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// run is a workflow run, as the runs list returns it.
type run struct {
	ID         int64  `json:"id"`
	HeadSHA    string `json:"head_sha"`
	Event      string `json:"event"`
	Status     string `json:"status"`
	Conclusion string `json:"conclusion"`
	HTMLURL    string `json:"html_url"`
}

// runPage is the newest runs of a workflow on a branch, newest first.
type runPage struct {
	Runs []run `json:"workflow_runs"`
}

// runs lists the newest 100 runs of the workflow on branch, of every event
// (a workflow_dispatch run builds as well as a push run), as a conditional
// request.
func (c *Checker) runs(ctx context.Context, repo, workflow, branch string) (runPage, error) {
	path := "/actions/workflows/" + url.PathEscape(workflow) + "/runs?" +
		url.Values{"branch": {branch}, "per_page": {"100"}}.Encode()
	return c.runPages.get(ctx, c.API, githubapi.Call{Repo: repo, Path: path, ETagKey: "requires " + repo + " " + path})
}

// built leaves out pull request runs: they build a pull request's head, not
// the branch.
func (r run) built() bool { return !strings.HasPrefix(r.Event, "pull_request") }

func (r run) state() model.State { return model.CIState(r.Status, r.Conclusion) }

// lastSuccess is the newest run that passed.
func (p runPage) lastSuccess() (run, bool) {
	for _, r := range p.Runs {
		if r.built() && r.state() == model.OK {
			return r, true
		}
	}
	return run{}, false
}

// newestFor is the newest run for one of commits.
func (p runPage) newestFor(commits map[string]bool) (run, bool) {
	for _, r := range p.Runs {
		if r.built() && commits[r.HeadSHA] {
			return r, true
		}
	}
	return run{}, false
}
