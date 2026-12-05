package plan

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/notes"
)

// errNoCommitLister: the package's notes cannot be written.
var errNoCommitLister = errors.New("release notes of the package's commits need a GitHub repo and the GitHub App (github: in the config)")

// releaseNotes lists the commits of req, from its previous tag up to its
// commit within the package's path, as the notes to write; the commits
// scoped to the other packages of its repo are theirs.
func releaseNotes(ctx context.Context, plat Platform, cat catalog.Catalog, p catalog.Package, req adapter.ReleaseRequest) (notes.Release, error) {
	l, ok := plat.CommitLister(p)
	if !ok {
		return notes.Release{}, errNoCommitLister
	}
	rng, err := l.Commits(ctx, p, req.PreviousTag, req.Commit)
	if err != nil {
		return notes.Release{}, err
	}
	return notes.Release{
		Tag: req.Tag, PreviousTag: req.PreviousTag, Path: p.Path,
		Package: p.Name, Others: cat.Siblings(p), CommitRange: rng,
	}, nil
}

// commitsOf names commits in a warning: short SHA and header, e.g.
// "cfd2863 fix(elements)".
func commitsOf(es []notes.Entry) string {
	out := make([]string, 0, len(es))
	for _, e := range es {
		sha := e.SHA
		if len(sha) > 7 {
			sha = sha[:7]
		}
		out = append(out, fmt.Sprintf("%s %s(%s)", sha, e.Type, e.Scope))
	}
	return strings.Join(out, ", ")
}

// isAre is the verb for n commits.
func isAre(n int) string {
	if n == 1 {
		return "is"
	}
	return "are"
}

// shas are the commits a release's notes list, for the fingerprint.
func shas(r notes.Release) []string {
	out := make([]string, 0, len(r.Commits))
	for _, c := range r.Commits {
		out = append(out, c.SHA)
	}
	return out
}

// editedNotes are the notes the user changed in the preview: those sent
// for a release step that writes notes and different from what Beacon
// wrote. Notes sent unchanged are not kept, so that they are written again
// when the step fires (with what the steps before it committed).
func editedNotes(s StepPreview, sent map[string]string) string {
	n, ok := sent[s.Key]
	if !ok || s.Type != model.StepRelease || s.Notes == "" || sameNotes(n, s.Notes) {
		return ""
	}
	return n
}

// sameNotes compares notes as a textarea sends them back: line endings and
// surrounding white space do not count.
func sameNotes(a, b string) bool {
	norm := func(s string) string { return strings.TrimSpace(strings.ReplaceAll(s, "\r\n", "\n")) }
	return norm(a) == norm(b)
}
