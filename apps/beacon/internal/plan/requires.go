package plan

import (
	"context"
	"errors"
	"fmt"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

var errNoPrerequisite = errors.New("only workflows of GitHub repos can be checked")

// checkRequirement asks the platform whether one prerequisite workflow is up
// to date for commit on branch. The preview and the runner both ask here.
func checkRequirement(ctx context.Context, plat Platform, p catalog.Package, q catalog.Requirement, branch, commit string) (model.Check, error) {
	pc, ok := plat.Prerequisite(p)
	if !ok {
		return model.Check{}, errNoPrerequisite
	}
	return pc.Check(ctx, p, q, branch, commit)
}

// waitsFor says what a step waits for: a pending check.
func waitsFor(c model.Check) string {
	return fmt.Sprintf("waits for %s (%s)", c.Workflow, c.Detail)
}

// blockedBy says why a step cannot go on: a failed check. It is part of a
// preview's errors, so it holds no ids, links or times (the fingerprint
// covers it).
func blockedBy(c model.Check, then string) string {
	return fmt.Sprintf("%s %s: re-run it, then %s", c.Workflow, c.Detail, then)
}

// requirement checks one prerequisite once per pass: the steps of a batch
// share the answer for their commit.
func (w *world) requirement(ctx context.Context, p catalog.Package, q catalog.Requirement, branch, commit string) (model.Check, error) {
	key := p.Repo.URL + "\x00" + q.Name() + "\x00" + branch + "\x00" + commit
	if c, ok := w.checks[key]; ok {
		return c.check, c.err
	}
	c, err := checkRequirement(ctx, w.plat, p, q, branch, commit)
	if w.checks == nil {
		w.checks = map[string]checked{}
	}
	w.checks[key] = checked{c, err}
	return c, err
}

// checked is a check's answer, kept for the pass.
type checked struct {
	check model.Check
	err   error
}

// requirementsMet checks the package's prerequisite workflows at commit
// before a step tags it or re-runs its build. true: every one is ok. A
// pending one leaves the step where it is, its Detail saying what it waits
// for (Progress does not move, so StallTimeout bounds the wait); a run that
// is expected but has not started within ExpectTimeout fails it, as a failed
// workflow does (resume it once the workflow passed). A check that cannot be
// read is asked again on the next pass.
func (r *Runner) requirementsMet(ctx context.Context, w *world, run *model.Run, p catalog.Package, st *model.Step, branch, commit string) bool {
	key := expectKey(run.ID, st)
	for _, q := range p.Requires {
		c, err := w.requirement(ctx, p, q, branch, commit)
		switch {
		case err != nil:
			st.Detail = "cannot check " + q.Name() + ", retrying: " + err.Error()
			return false
		case c.State == model.Failed:
			r.fail(w, st, blockedBy(c, "resume"))
			return false
		case c.State == model.Pending:
			st.Detail = waitsFor(c)
			r.expect(w, key, st, c)
			return false
		}
	}
	delete(r.expecting, key)
	return true
}

// expect fails a step whose expected run has not started for ExpectTimeout
// (counted from when the runner first saw it missing).
func (r *Runner) expect(w *world, key string, st *model.Step, c model.Check) {
	since, seen := r.expecting[key]
	switch {
	case !c.Expected:
		delete(r.expecting, key)
	case !seen:
		r.expecting[key] = w.now
	case w.now.Sub(since) > ExpectTimeout:
		r.fail(w, st, fmt.Sprintf("the expected %s run for %s did not start within %s", c.Workflow, short(c.SHA), ExpectTimeout))
	}
}

// expectKey names a step's attempt in Runner.expecting: a resumed step
// counts its wait anew.
func expectKey(run int64, st *model.Step) string {
	return fmt.Sprint(statusKey(run, st.Key), "#", st.Attempt)
}

// rerunReady checks the prerequisites of a re-run at its tag's commit. A
// package without any re-runs without reading the repo.
func (r *Runner) rerunReady(ctx context.Context, w *world, run *model.Run, p catalog.Package, st *model.Step) bool {
	if len(p.Requires) == 0 {
		return true
	}
	refs, err := w.plat.Refs(ctx, p.Repo)
	if err != nil {
		st.Detail = "cannot read the repo, retrying: " + err.Error()
		return false
	}
	tag, ok := refs.Tag(st.Tag)
	if !ok {
		r.fail(w, st, "the tag "+st.Tag+" was not found")
		return false
	}
	branch, _, _ := refs.Head(p.Branch)
	return r.requirementsMet(ctx, w, run, p, st, branch, tag.Commit)
}
