package plan

import (
	"context"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// requirements previews the package's prerequisite workflows at the commit a
// step would tag (or re-run the build of): every check is shown on the step;
// a pending one is a warning and a wait (the run can start, the step waits),
// a failed one an error. Neither the checks nor the waits are part of the
// fingerprint: a workflow that passes between the preview and the start
// changes nothing the user confirmed. A release with needs tags the head
// when it fires, so it is checked now and again then.
func (pl *planner) requirements(ctx context.Context, p catalog.Package, ps model.PlanStep, sp *StepPreview, branch, commit string) {
	for _, q := range p.Requires {
		c, err := checkRequirement(ctx, pl.plat, p, q, branch, commit)
		switch {
		case err != nil:
			pl.warn("%s: cannot check %s (checked again when the step fires): %v", ps.Key, q.Name(), err)
			continue
		case c.State == model.Pending:
			sp.Waits = append(sp.Waits, waitsFor(c))
			pl.warn("%s: %s", ps.Key, waitsFor(c))
		case c.State == model.Failed:
			pl.fail("%s: %s", ps.Key, blockedBy(c, "preview again"))
		}
		sp.Requires = append(sp.Requires, c)
	}
	if len(p.Requires) > 0 && len(ps.Needs) > 0 {
		names := make([]string, 0, len(p.Requires))
		for _, q := range p.Requires {
			names = append(names, q.Name())
		}
		pl.warn("%s: checked again at the commit it tags; the steps it needs may start %s", ps.Key, strings.Join(names, ", "))
	}
}

// rerunRequirements previews the prerequisites of a re-run at its tag's
// commit. A package without any is not read for them.
func (pl *planner) rerunRequirements(ctx context.Context, p catalog.Package, ps model.PlanStep, sp *StepPreview) {
	if len(p.Requires) == 0 {
		return
	}
	refs, err := pl.repoRefs(ctx, p.Repo)
	tag, found := refs.Tag(sp.Tag)
	switch {
	case err != nil:
		pl.warn("%s: cannot read the refs of %s to check its prerequisites (checked again when the step fires): %v", ps.Key, p.Repo.URL, err)
	case !found:
		pl.fail("%s: the tag %s was not found", ps.Key, sp.Tag)
	default:
		branch, _, _ := refs.Head(p.Branch)
		pl.requirements(ctx, p, ps, sp, branch, tag.Commit)
	}
}
