package plan

import (
	"context"
	"errors"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// watchJobs follows the jobs of the CI run of a release or re-run step's
// version, for the step's timeline. It asks every StatusEvery while the run
// is in progress (sooner after KickJobs), once more as soon as the run has
// finished (so the jobs' final states are kept even when the step ends in
// this pass), and stops when the recorded jobs of the run have all finished.
// A platform error is logged and asked again later: the jobs only inform, the
// step is decided by the chain.
func (r *Runner) watchJobs(ctx context.Context, w *world, run *model.Run, p catalog.Package, st *model.Step) error {
	built := versionCells(p, w.states[p.Name], st.Version)[model.Built]
	if built.Ref == "" || built.State == model.Missing {
		return nil
	}
	jl, ok := w.plat.JobLister(p)
	if !ok {
		return nil
	}
	key := statusKey(run.ID, st.Key)
	last := r.lastJobs[key]
	finished := built.State != model.Pending
	if finished {
		settled, err := r.jobsSettled(ctx, p.Name, st.Version, built.Ref)
		if err != nil || settled {
			return err
		}
	}
	if w.now.Sub(last) < r.StatusEvery && !(finished && last.Before(built.Since)) {
		return nil
	}
	r.lastJobs[key] = w.now
	jobs, err := jl.Jobs(ctx, p, built.Ref)
	switch {
	case errors.Is(err, platform.ErrNotModified):
		return nil
	case err != nil:
		r.Log.Warn("cannot read the CI jobs", "package", p.Name, "version", st.Version, "run", built.Ref, "err", err)
		return nil
	}
	changed, err := r.Store.SaveJobs(ctx, p.Name, st.Version, jobs)
	if err != nil {
		return err
	}
	if changed {
		r.publish(observe.Notice{Packages: []string{p.Name}, Runs: []int64{run.ID}})
	}
	return nil
}

// jobsSettled reports whether the recorded jobs of a CI run have all
// finished (and there is at least one).
func (r *Runner) jobsSettled(ctx context.Context, pkg, version, ciRun string) (bool, error) {
	jobs, err := r.Store.Jobs(ctx, pkg, version)
	if err != nil {
		return false, err
	}
	seen := false
	for _, j := range jobs {
		if j.Run != ciRun {
			continue
		}
		if !j.Done() {
			return false, nil
		}
		seen = true
	}
	return seen, nil
}
