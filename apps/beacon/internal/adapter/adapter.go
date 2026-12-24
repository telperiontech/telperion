// Package adapter defines Beacon's adapter layers. Read adapters return
// observations keyed by package + version; they never write to the store and
// know nothing about plans. Write capabilities (triggers, re-runs, deploys)
// are separate interfaces; the plan runner checks before every write whether
// its result already exists. Implementations live in sub-packages and use
// plain net/http (go-kit's httpclient), no vendor SDKs.
package adapter

import (
	"context"
	"errors"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Tag is a tag and the commit it points at (peeled for annotated tags).
type Tag struct {
	Name   string
	Commit string
}

// Refs is what a repo advertises: its tags, its branch heads and the default
// branch.
type Refs struct {
	Tags    []Tag
	Heads   map[string]string // branch name → commit
	Default string            // the branch HEAD points at; "" if not advertised
}

// Head returns a branch's commit; branch "" is the default branch.
func (r Refs) Head(branch string) (name, commit string, ok bool) {
	if branch == "" {
		branch = r.Default
	}
	commit, ok = r.Heads[branch]
	return branch, commit, ok
}

// Tag returns the tag of that name.
func (r Refs) Tag(name string) (Tag, bool) {
	for _, t := range r.Tags {
		if t.Name == name {
			return t, true
		}
	}
	return Tag{}, false
}

// Source lists a repo's refs.
type Source interface {
	Refs(ctx context.Context, repo catalog.Repo) (Refs, error)
}

// CI reports the runs that tags started, as built observations.
type CI interface {
	Runs(ctx context.Context, pkg catalog.Package, tags catalog.TagMatcher) ([]model.Obs, error)
}

// ErrMaybeUnpublished is wrapped by the error of an artifact poll whose
// registry does not tell "nothing is published yet" from "private". It stays
// visible as the poll's error, but does not back the job off: the first
// version of a new package is noticed as fast as any other.
var ErrMaybeUnpublished = errors.New("not published yet, or private")

// Artifact reports which versions are published.
type Artifact interface {
	Versions(ctx context.Context, pkg catalog.Package) ([]model.Obs, error)
}

// VersionChecker asks a registry about one version, where that answer is
// fresher than the list Versions reads (npm serves the list from a CDN cache
// for up to 5 minutes; a single version is not cached). found is false while
// the version is not published; obs is its published observation once it is.
type VersionChecker interface {
	HasVersion(ctx context.Context, pkg catalog.Package, version string) (obs model.Obs, found bool, err error)
}

// Runtime reports which version runs on one deployment target: the running
// version (Exclusive), and any other version it knows failed to start there
// (a deployment the target rolled back).
type Runtime interface {
	Running(ctx context.Context, pkg string, d catalog.Deploy) ([]model.Obs, error)
}

// ChangeLister counts the commits on a branch since a tag (unreleased
// changes), within the package's path.
type ChangeLister interface {
	Unreleased(ctx context.Context, pkg catalog.Package, tag, branch string) (model.Unreleased, error)
}

// PrerequisiteChecker says whether a workflow a package's build depends on
// is up to date for a commit: ok, pending (running or expected) or failed.
// branch is the branch the commit is on. Every outcome is a model.Check; the
// error is for a failure to read.
type PrerequisiteChecker interface {
	Check(ctx context.Context, pkg catalog.Package, req catalog.Requirement, branch, commit string) (model.Check, error)
}

// ReleaseRequest is one release to start. Beacon computed the version and the
// tag, and read the commit (the branch head) under the repo lock.
type ReleaseRequest struct {
	Package catalog.Package
	Version string
	Tag     string
	Bump    string // major | minor | patch; "" for an exact version
	// PreviousTag is the package's latest tag before this release ("" for its
	// first): the start of the range its notes cover.
	PreviousTag string
	// Notes are the release notes Beacon wrote, for a trigger configured to
	// use them ("" otherwise).
	Notes  string
	Branch string
	Commit string
	Plan   int64 // the plan run, for the receiver's reference
}

// Fired is what a write started: a link and a short note.
type Fired struct {
	URL    string `json:"url,omitempty"`
	Detail string `json:"detail,omitempty"`
}

// Trigger starts a release. Its result is observed through the chain (the
// tag, the CI run, the artifact), not reported by the trigger.
type Trigger interface {
	// Describe says what Fire would do, for the preview. No I/O.
	Describe(req ReleaseRequest) string
	Fire(ctx context.Context, req ReleaseRequest) (Fired, error)
}

// NotesPreviewer is a trigger whose host writes the release notes (GitHub's
// generated notes): it shows them for the preview and writes nothing. ok is
// false when the package's release gets no such notes.
type NotesPreviewer interface {
	PreviewNotes(ctx context.Context, req ReleaseRequest) (notes string, ok bool, err error)
}

// Rerunner re-runs the failed jobs of the CI run a tag started.
type Rerunner interface {
	Rerun(ctx context.Context, pkg catalog.Package, tag string) (Fired, error)
}

// JobLister lists the jobs of a CI run (the built stage's Ref), with their
// steps. A conditional implementation returns httpclient.ErrNotModified when
// nothing changed since its last answer.
type JobLister interface {
	Jobs(ctx context.Context, pkg catalog.Package, run string) ([]model.Job, error)
}

// DeployRef identifies a started deployment.
type DeployRef struct {
	ID  string `json:"id"`
	URL string `json:"url,omitempty"`
}

// Deployer sets the version a target runs, and reports how that went.
type Deployer interface {
	Deploy(ctx context.Context, pkg string, d catalog.Deploy, version string) (DeployRef, error)
	// DeployStatus is pending, ok or failed, with a short detail.
	DeployStatus(ctx context.Context, d catalog.Deploy, ref DeployRef) (model.State, string, error)
}

// GitHubTokens returns tokens for a GitHub repo "owner/name": read-only ones
// for observing, write ones for actions. "" means anonymous (no App).
type GitHubTokens interface {
	Token(ctx context.Context, repo string) (string, error)
	WriteToken(ctx context.Context, repo string) (string, error)
	// PullRequestToken may also push branches and open pull requests.
	PullRequestToken(ctx context.Context, repo string) (string, error)
}

// ErrNoApp: a GitHub write without a GitHub App.
var ErrNoApp = errors.New("writing to GitHub needs the GitHub App (github: in the config)")

// Anonymous is GitHubTokens without an App.
type Anonymous struct{}

// Token returns "".
func (Anonymous) Token(context.Context, string) (string, error) { return "", nil }

// WriteToken fails: anonymous access cannot write.
func (Anonymous) WriteToken(context.Context, string) (string, error) { return "", ErrNoApp }

// PullRequestToken fails: anonymous access cannot write.
func (Anonymous) PullRequestToken(context.Context, string) (string, error) { return "", ErrNoApp }
