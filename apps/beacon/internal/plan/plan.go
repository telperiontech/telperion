// Package plan runs Beacon's writes. Every write is a step of a plan run: a
// one-click action (release, deploy, re-run) is a one-step plan, and recipes
// and ad-hoc plans are DAGs of release, update-deps and deploy steps ordered
// by needs. Previews, locks, limits, audit and the step state machine are one
// code path for all of them.
//
// A step is done when the chain says so, not when it was triggered: firing
// only moves it to running; observations move it to done or failed. Before
// every write the step checks whether its result already exists and adopts
// it, so a retried, resumed or restarted step never fires twice for one
// version.
package plan

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

// Platform is what plans read and write through: the adapters of the
// current catalog (bind.Set).
type Platform interface {
	Refs(ctx context.Context, repo catalog.Repo) (adapter.Refs, error)
	Trigger(p catalog.Package) (adapter.Trigger, bool)
	Rerunner(p catalog.Package) (adapter.Rerunner, bool)
	// JobLister follows the jobs of a release's CI run, for the step's timeline.
	JobLister(p catalog.Package) (adapter.JobLister, bool)
	// VersionChecker checks that a release's version is published, fresher
	// than the observed version list.
	VersionChecker(p catalog.Package) (adapter.VersionChecker, bool)
	// LogReader and DeployLogReader read the logs a step's page shows.
	LogReader(p catalog.Package) (adapter.LogReader, bool)
	DeployLogReader(p catalog.Package, target string) (adapter.DeployLogReader, catalog.Deploy, bool)
	Deployer(p catalog.Package, target string) (adapter.Deployer, catalog.Deploy, bool)
	Committer(p catalog.Package) (adapter.Committer, bool)
	// CommitLister lists a release's commits, for the notes Beacon writes.
	CommitLister(p catalog.Package) (adapter.CommitLister, bool)
	// ChangeLister counts the unreleased commits a release preview shows.
	ChangeLister(p catalog.Package) (adapter.ChangeLister, bool)
	// Prerequisite checks the workflows a package's build depends on
	// (requires) before a release tags or a failed build is re-run.
	Prerequisite(p catalog.Package) (adapter.PrerequisiteChecker, bool)
}

// Env is the planner's and runner's world.
type Env struct {
	Store    *store.Store
	Platform func(catalog.Catalog) (Platform, error)
	Wake     func(packages ...string) // poll these packages now (and hot)
	Publish  func(observe.Notice)
	Log      *slog.Logger
	Now      func() time.Time
}

// Errors of Start. The preview that goes with them says why.
var (
	ErrInvalid = errors.New("the plan has errors")
	ErrMoved   = errors.New("the state changed since the preview; check the new preview")
	ErrConfirm = errors.New("a major version change needs its own confirmation")
)

// Timeouts of running steps.
const (
	// TagTimeout: a release whose tag has not appeared by then failed (the
	// trigger did not create it).
	TagTimeout = 30 * time.Minute
	// StallTimeout: a running step with no observed progress for this long
	// failed. A paused step (a pull request waiting for its merge) has none.
	StallTimeout = 2 * time.Hour
	// ExpectTimeout: a step waiting for a prerequisite workflow whose run is
	// expected (a commit changed its paths) failed when no run started by
	// then.
	ExpectTimeout = 10 * time.Minute
)

func (e Env) now() time.Time {
	if e.Now != nil {
		return e.Now()
	}
	return time.Now()
}

func (e Env) wake(pkgs ...string) {
	if e.Wake != nil {
		e.Wake(pkgs...)
	}
}

func (e Env) publish(n observe.Notice) {
	if e.Publish != nil {
		e.Publish(n)
	}
}

// lock names.
func packageLock(pkg string) string  { return "package:" + pkg }
func repoLock(r catalog.Repo) string { return "repo:" + r.URL }

// lastStage is the last stage a release or a re-run reaches by itself (the
// default until): deploys are made by deploy steps, so it is the stage
// before deployed.
func lastStage(p catalog.Package) model.Stage {
	chain := slices.DeleteFunc(p.Chain(), func(s model.Stage) bool { return s == model.Deployed })
	return chain[len(chain)-1]
}
