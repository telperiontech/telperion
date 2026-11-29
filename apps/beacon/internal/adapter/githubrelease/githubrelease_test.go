package githubrelease

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

type tokens struct{}

func (tokens) Token(context.Context, string) (string, error)            { return "read", nil }
func (tokens) WriteToken(context.Context, string) (string, error)       { return "write", nil }
func (tokens) PullRequestToken(context.Context, string) (string, error) { return "pr", nil }

func TestFire(t *testing.T) {
	var created, generated map[string]any
	existing := map[string]bool{"/repos/acme/libs/git/ref/tags/js-utils-v1.0.0": true}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodGet && strings.Contains(r.URL.Path, "/git/ref/"):
			if !existing[r.URL.Path] {
				http.NotFound(w, r)
				return
			}
			_, _ = w.Write([]byte(`{}`))
		case r.Method == http.MethodPost && r.URL.Path == "/repos/acme/libs/releases/generate-notes":
			if r.Header.Get("Authorization") != "Bearer write" {
				http.Error(w, "generating notes needs a write token", http.StatusForbidden)
				return
			}
			_ = json.NewDecoder(r.Body).Decode(&generated)
			_, _ = w.Write([]byte(`{"name": "js-utils-v1.1.0", "body": "the notes"}`))
		case r.Method == http.MethodPost && r.URL.Path == "/repos/acme/libs/releases":
			if r.Header.Get("Authorization") != "Bearer write" {
				http.Error(w, "read token used for a write", http.StatusForbidden)
				return
			}
			_ = json.NewDecoder(r.Body).Decode(&created)
			_, _ = w.Write([]byte(`{"html_url": "https://github.example.com/acme/libs/releases/tag/js-utils-v1.1.0"}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	trig := Trigger{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: tokens{}}}
	pkg := catalog.Package{Name: "js-utils", Repo: catalog.Repo{GitHub: "acme/libs"},
		Release: &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesGenerate}}}
	req := adapter.ReleaseRequest{Package: pkg, Version: "1.1.0", Tag: "js-utils-v1.1.0", PreviousTag: "js-utils-v1.0.0", Branch: "main", Commit: "abcdef0123"}

	if d := trig.Describe(req); d != "create the GitHub release js-utils-v1.1.0 at abcdef0 on main, with release notes generated since js-utils-v1.0.0" {
		t.Errorf("Describe = %q", d)
	}
	fired, err := trig.Fire(context.Background(), req)
	if err != nil || !strings.HasSuffix(fired.URL, "/js-utils-v1.1.0") {
		t.Fatalf("fired = %+v %v", fired, err)
	}
	if generated["tag_name"] != "js-utils-v1.1.0" || generated["target_commitish"] != "abcdef0123" || generated["previous_tag_name"] != "js-utils-v1.0.0" {
		t.Errorf("generate-notes request = %v", generated)
	}
	if created["tag_name"] != "js-utils-v1.1.0" || created["target_commitish"] != "abcdef0123" || created["body"] != "the notes" {
		t.Errorf("release request = %v", created)
	}
	if _, ok := created["generate_release_notes"]; ok {
		t.Errorf("GitHub would pick the previous release itself: %v", created)
	}

	// Notes edited in the preview are released as they are.
	generated, created = nil, nil
	edited := req
	edited.Notes = "said better"
	if _, err := trig.Fire(context.Background(), edited); err != nil {
		t.Fatal(err)
	}
	if generated != nil || created["body"] != "said better" {
		t.Errorf("edited notes = generated %v, release %v", generated, created)
	}

	// The preview shows GitHub's notes and creates nothing.
	generated, created = nil, nil
	if n, ok, err := trig.PreviewNotes(context.Background(), req); err != nil || !ok || n != "the notes" || created != nil ||
		generated["previous_tag_name"] != "js-utils-v1.0.0" {
		t.Errorf("PreviewNotes = %q %v %v; generated %v, created %v", n, ok, err, generated, created)
	}
	beacons := req
	beacons.Package.Release = &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesPackage}}
	if _, ok, _ := trig.PreviewNotes(context.Background(), beacons); ok {
		t.Error("notes: package previewed GitHub's notes")
	}

	// A first release has no previous tag to send.
	generated = nil
	first := req
	first.Version, first.Tag, first.PreviousTag = "0.1.0", "js-utils-v0.1.0", ""
	if _, err := trig.Fire(context.Background(), first); err != nil {
		t.Fatal(err)
	}
	if _, ok := generated["previous_tag_name"]; ok {
		t.Errorf("first release sent a previous tag: %v", generated)
	}
	if d := trig.Describe(first); d != "create the GitHub release js-utils-v0.1.0 at abcdef0 on main, with generated release notes" {
		t.Errorf("Describe = %q", d)
	}

	// Without notes, nothing is generated.
	generated, created = nil, nil
	none := req
	none.Package.Release = &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesNone}}
	if _, err := trig.Fire(context.Background(), none); err != nil {
		t.Fatal(err)
	}
	if generated != nil || created["body"] != nil {
		t.Errorf("notes: none generated notes: %v %v", generated, created)
	}

	// notes: package releases with the notes Beacon wrote.
	generated, created = nil, nil
	own := req
	own.Package.Path = "libs/js-utils"
	own.Package.Release = &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesPackage}}
	own.Notes = "### Features\n\n- a feature\n"
	if d := trig.Describe(own); d != "create the GitHub release js-utils-v1.1.0 at abcdef0 on main, with release notes of libs/js-utils since js-utils-v1.0.0" {
		t.Errorf("Describe = %q", d)
	}
	if _, err := trig.Fire(context.Background(), own); err != nil {
		t.Fatal(err)
	}
	if generated != nil || created["body"] != own.Notes {
		t.Errorf("notes: package = generated %v, release %v", generated, created)
	}

	created = nil
	req.Version, req.Tag = "1.0.0", "js-utils-v1.0.0"
	fired, err = trig.Fire(context.Background(), req)
	if err != nil || created != nil || !strings.HasPrefix(fired.Detail, "adopted") {
		t.Errorf("an existing tag was not adopted: %+v %v %v", fired, err, created)
	}
}
