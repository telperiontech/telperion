// Package githubrelease starts a release by creating a GitHub release with a
// new tag at the branch head (the `gh release create --target <sha>`
// equivalent), or only the tag (Git refs API). The tag push starts the
// repo's tag-triggered publish workflow: tags created with an App
// installation token do trigger workflows.
package githubrelease

import (
	"context"
	"errors"
	"fmt"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// Trigger implements adapter.Trigger.
type Trigger struct {
	API githubapi.API
}

var (
	_ adapter.Trigger        = Trigger{}
	_ adapter.NotesPreviewer = Trigger{}
)

// Describe says what Fire does.
func (t Trigger) Describe(req adapter.ReleaseRequest) string {
	cfg := settings(req)
	at := fmt.Sprintf("at %s on %s", short(req.Commit), req.Branch)
	if req.Commit == "" {
		at = "at the head of " + req.Branch + " when it fires" // after the steps it needs
	}
	switch {
	case cfg.TagOnly:
		return fmt.Sprintf("create the tag %s %s", req.Tag, at)
	case cfg.Notes == catalog.NotesPackage:
		return fmt.Sprintf("create the GitHub release %s %s, with release notes of %s", req.Tag, at, changesOf(req))
	case cfg.Notes == catalog.NotesGenerate && req.PreviousTag != "":
		return fmt.Sprintf("create the GitHub release %s %s, with release notes generated since %s", req.Tag, at, req.PreviousTag)
	case cfg.Notes == catalog.NotesGenerate:
		return fmt.Sprintf("create the GitHub release %s %s, with generated release notes", req.Tag, at)
	}
	return fmt.Sprintf("create the GitHub release %s %s", req.Tag, at)
}

// Fire creates the release (or tag). A tag that exists already is adopted.
func (t Trigger) Fire(ctx context.Context, req adapter.ReleaseRequest) (adapter.Fired, error) {
	repo := req.Package.Repo.GitHub
	if repo == "" || req.Commit == "" {
		return adapter.Fired{}, errors.New("a GitHub release needs a GitHub repo and a commit")
	}
	exists, err := t.API.RefExists(ctx, repo, "tags/"+req.Tag)
	if err != nil {
		return adapter.Fired{}, err
	}
	if exists {
		return adapter.Fired{Detail: "adopted: the tag " + req.Tag + " exists"}, nil
	}
	cfg := settings(req)
	if cfg.TagOnly {
		err := t.API.Do(ctx, githubapi.Call{
			Method: "POST", Repo: repo, Path: "/git/refs", Write: true,
			Body: map[string]string{"ref": "refs/tags/" + req.Tag, "sha": req.Commit},
		}, nil)
		return adapter.Fired{Detail: "created the tag " + req.Tag}, err
	}
	body := map[string]any{"tag_name": req.Tag, "target_commitish": req.Commit, "name": req.Tag}
	switch {
	case req.Notes != "": // Beacon's notes, or notes edited in the preview
		body["body"] = req.Notes
	case cfg.Notes == catalog.NotesGenerate:
		notes, err := t.generateNotes(ctx, req)
		if err != nil {
			return adapter.Fired{}, err
		}
		body["body"] = notes
	}
	var rel struct {
		HTMLURL string `json:"html_url"`
	}
	err = t.API.Do(ctx, githubapi.Call{Method: "POST", Repo: repo, Path: "/releases", Write: true, Body: body}, &rel)
	return adapter.Fired{URL: rel.HTMLURL, Detail: "created the release " + req.Tag}, err
}

// PreviewNotes shows the notes GitHub would generate (notes: generate),
// writing nothing.
func (t Trigger) PreviewNotes(ctx context.Context, req adapter.ReleaseRequest) (string, bool, error) {
	cfg := settings(req)
	if cfg.TagOnly || cfg.Notes != catalog.NotesGenerate || req.Package.Repo.GitHub == "" {
		return "", false, nil
	}
	notes, err := t.generateNotes(ctx, req)
	return notes, err == nil, err
}

// generateNotes has GitHub write the notes from the package's previous tag,
// not from the repo's previous release (another package's, in a monorepo).
// It writes nothing.
func (t Trigger) generateNotes(ctx context.Context, req adapter.ReleaseRequest) (string, error) {
	in := map[string]string{"tag_name": req.Tag, "target_commitish": req.Commit}
	if req.PreviousTag != "" {
		in["previous_tag_name"] = req.PreviousTag
	}
	var out struct {
		Body string `json:"body"`
	}
	err := t.API.Do(ctx, githubapi.Call{
		Method: "POST", Repo: req.Package.Repo.GitHub, Path: "/releases/generate-notes", Write: true, Body: in,
	}, &out)
	if err != nil {
		return "", fmt.Errorf("generating the release notes: %w", err)
	}
	return out.Body, nil
}

// changesOf names the changes Beacon's notes list, for Describe.
func changesOf(req adapter.ReleaseRequest) string {
	where := "the repo"
	if p := req.Package.Path; p != "" {
		where = p
	}
	if req.PreviousTag == "" {
		return where
	}
	return where + " since " + req.PreviousTag
}

func settings(req adapter.ReleaseRequest) catalog.GitHubRelease {
	if r := req.Package.Release; r != nil && r.GitHubRelease != nil {
		return *r.GitHubRelease
	}
	return catalog.GitHubRelease{Notes: catalog.NotesGenerate}
}

func short(sha string) string {
	if len(sha) > 7 {
		return sha[:7]
	}
	return sha
}
