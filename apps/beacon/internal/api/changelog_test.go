package api

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/changelog"
)

// fakeReleases is a repo with releases of two packages.
type fakeReleases struct{}

func (fakeReleases) ReleaseLister(catalog.Package) (adapter.ReleaseLister, bool) {
	return fakeReleases{}, true
}

func (fakeReleases) Releases(context.Context, catalog.Repo) ([]adapter.Release, error) {
	at := time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)
	return []adapter.Release{
		{Tag: "stuck-v1.0.0", URL: "https://github.com/acme/p/releases/tag/stuck-v1.0.0", Published: at, Body: "- stuck"},
		{Tag: "calm-v2.0.0", URL: "https://github.com/acme/p/releases/tag/calm-v2.0.0", Published: at, Body: "### Features\n\n- two", BodyHTML: "<h3>Features</h3>"},
		{Tag: "calm-v1.0.0", URL: "https://github.com/acme/p/releases/tag/calm-v1.0.0", Published: at.AddDate(0, -1, 0), Body: "- one"},
	}, nil
}

func TestChangelog(t *testing.T) {
	srv, _, _ := newServer(t)
	get := func(path string) *http.Response {
		req, _ := http.NewRequest(http.MethodGet, srv.URL+path, nil)
		req.SetBasicAuth("admin", "a long admin password")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { resp.Body.Close() })
		return resp
	}

	resp := get("/api/packages/calm/changelog")
	var c changelog.Changelog
	if err := json.NewDecoder(resp.Body).Decode(&c); err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("changelog = %d %v", resp.StatusCode, err)
	}
	if len(c.Entries) != 2 || c.Entries[0].Version != "2.0.0" || c.Entries[0].BodyHTML != "<h3>Features</h3>" || c.Entries[1].Version != "1.0.0" {
		t.Errorf("entries = %+v", c.Entries)
	}

	resp = get("/api/packages/calm/changelog.md")
	b, _ := io.ReadAll(resp.Body)
	if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "text/markdown") {
		t.Errorf("content type = %q", ct)
	}
	if md := string(b); !strings.HasPrefix(md, "# Changelog of calm\n\n## [2.0.0](https://github.com/acme/p/releases/tag/calm-v2.0.0) (2026-11-20)\n\n### Features") ||
		strings.Contains(md, "stuck") {
		t.Errorf("markdown =\n%s", md)
	}

	if resp := get("/api/packages/nope/changelog"); resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown package = %d", resp.StatusCode)
	}
}
