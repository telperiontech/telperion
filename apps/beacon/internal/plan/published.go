package plan

import (
	"context"
	"slices"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
)

// watchPublished checks a release's version on its registry while the step
// waits for it to be published: every StatusEvery, once the stage before
// published (the build) is ok, until the version is there. Only registries
// whose single-version answer is fresher than the version list the poller
// reads have a checker (npm: its list is cached for up to 5 minutes). A
// found version is observed as published, so the step goes on without
// waiting for the list; every check is summed for the step's timeline.
func (r *Runner) watchPublished(ctx context.Context, w *world, run *model.Run, p catalog.Package, st *model.Step) error {
	chain := p.Chain()
	at := slices.Index(chain, model.Published)
	if at < 0 || slices.Index(chain, st.Until) < at {
		return nil // no published stage, or the step does not wait for it
	}
	cells := versionCells(p, w.states[p.Name], st.Version)
	if cells[model.Published].State == model.OK {
		return nil
	}
	if at > 0 && cells[chain[at-1]].State != model.OK {
		return nil // not built yet: nothing to publish
	}
	vc, ok := w.plat.VersionChecker(p)
	if !ok {
		return nil
	}
	key := statusKey(run.ID, st.Key)
	if w.now.Sub(r.lastChecks[key]) < r.StatusEvery {
		return nil
	}
	r.lastChecks[key] = w.now
	obs, found, err := vc.HasVersion(ctx, p, st.Version)
	problem := ""
	if err != nil {
		problem = err.Error()
		r.Log.Warn("cannot check the version on its registry", "package", p.Name, "version", st.Version, "err", err)
	}
	if err := r.Store.RecordCheck(ctx, p.Name, st.Version, found, problem); err != nil {
		return err
	}
	if found {
		if _, err := r.Store.Observe(ctx, []model.Obs{obs}); err != nil {
			return err
		}
	}
	r.publish(observe.Notice{Packages: []string{p.Name}, Runs: []int64{run.ID}})
	return nil
}
