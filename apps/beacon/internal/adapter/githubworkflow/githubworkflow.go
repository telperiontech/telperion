// Package githubworkflow checks a package's prerequisite workflows: whether
// a workflow its build depends on (e.g. one that builds the base image its
// Dockerfile starts FROM) is up to date for the commit a release tags.
//
// It asks about files, not runs: the workflow is up to date for a commit
// when no file its on.push path filter matches changed between the commit
// of its last successful run and that commit. A commit without a run is then
// either one the workflow does not run for (ok) or one whose run has not
// started yet (pending); a run for a commit in between that is still going
// is pending, and one that failed is failed.
package githubworkflow

import (
	"context"
	"errors"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubcontents"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Checker implements adapter.PrerequisiteChecker for GitHub Actions
// workflows. It keeps what it read (the workflow files at a commit, compares
// of two commits, the runs list's last answer for its ETag); build one per
// catalog.
type Checker struct {
	API githubapi.API

	triggers    triggers
	runPages    conditional[runPage]
	comparisons fixed[comparison]
}

var _ adapter.PrerequisiteChecker = (*Checker)(nil)

// New is a Checker on api.
func New(api githubapi.API) *Checker {
	return &Checker{API: api, triggers: triggers{files: githubcontents.Committer{API: api}}}
}

// Check says whether the workflow is up to date for commit on branch.
func (c *Checker) Check(ctx context.Context, pkg catalog.Package, req catalog.Requirement, branch, commit string) (model.Check, error) {
	if req.GitHubActions == nil || pkg.Repo.GitHub == "" {
		return model.Check{}, errors.New("only a GitHub Actions workflow of a GitHub repo can be checked")
	}
	wf, repo := req.Name(), pkg.Repo.GitHub
	trig, err := c.triggers.at(ctx, pkg.Repo, wf, commit)
	if err != nil {
		return model.Check{}, err
	}
	if !trig.runsOn(branch) {
		return result(wf, model.OK, "does not run on pushes to "+branch, run{HeadSHA: commit}), nil
	}
	runs, err := c.runs(ctx, repo, wf, branch)
	if err != nil {
		return model.Check{}, err
	}
	last, found := runs.lastSuccess()
	if !found {
		return result(wf, model.Failed, "has no successful run on "+branch, run{HeadSHA: commit}), nil
	}
	if last.HeadSHA == commit {
		return result(wf, model.OK, "built at "+short(commit), last), nil
	}
	cmp, err := c.compare(ctx, repo, last.HeadSHA, commit)
	if err != nil {
		return model.Check{}, err
	}
	switch {
	case cmp.Status == "identical":
		return result(wf, model.OK, "built at "+short(commit), last), nil
	case cmp.Status != "ahead":
		return result(wf, model.Failed, "was last built at "+short(last.HeadSHA)+", which is not in the history of "+short(commit), last), nil
	case !cmp.touches(trig):
		return result(wf, model.OK, "no changes to its paths since "+short(last.HeadSHA), last), nil
	}
	r, found := runs.newestFor(cmp.commits(commit))
	if !found {
		out := result(wf, model.Pending, "expected a run for "+short(commit)+", none started yet", run{HeadSHA: commit})
		out.Expected = true
		return out, nil
	}
	return result(wf, r.state(), describe(r), r), nil
}

// result is a check about run's commit.
func result(workflow string, state model.State, detail string, r run) model.Check {
	return model.Check{Workflow: workflow, State: state, Detail: detail, URL: r.HTMLURL, SHA: r.HeadSHA}
}

// describe says how a run stands, without ids or times (a failed check's
// detail is part of the preview's errors, which its fingerprint covers).
func describe(r run) string {
	switch r.state() {
	case model.Pending:
		return strings.ReplaceAll(r.Status, "_", " ") + " for " + short(r.HeadSHA)
	case model.Failed:
		d := "failed for " + short(r.HeadSHA)
		if r.Conclusion != "failure" {
			d += " (" + strings.ReplaceAll(r.Conclusion, "_", " ") + ")"
		}
		return d
	}
	return "built at " + short(r.HeadSHA)
}

func short(sha string) string {
	if len(sha) > 7 {
		return sha[:7]
	}
	return sha
}
