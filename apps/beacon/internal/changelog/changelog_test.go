package changelog

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

var day = time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)

func TestBuild(t *testing.T) {
	p := catalog.Package{Name: "js-utils", Tag: catalog.DefaultTag}
	c, err := Build(p, []adapter.Release{
		{Tag: "js-utils-v1.10.0"},
		{Tag: "js-utils-v1.9.0"},
		{Tag: "rx-utils-v9.0.0"},
		{Tag: "js-utils-v2.0.0-rc.1", Prerelease: true},
		{Tag: "js-utils-v1.10.1"},
	})
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, e := range c.Entries {
		got = append(got, e.Version)
	}
	if want := "2.0.0-rc.1 1.10.1 1.10.0 1.9.0"; strings.Join(got, " ") != want {
		t.Errorf("versions = %v, want %s (newest first, other packages left out)", got, want)
	}
}

func TestMarkdown(t *testing.T) {
	c := Changelog{Package: "lib", Entries: []Entry{
		{Version: "1.1.0", URL: "https://x/1.1.0", Date: day, Prerelease: true,
			Body: "## What's Changed\r\n* a change\r\n\r\n```\n# not a heading\n```\n\n**Full Changelog**: x"},
		{Version: "1.0.0", URL: "https://x/1.0.0", Date: day, Body: "### Features\n\n- one\n"},
		{Version: "0.1.0", URL: "https://x/0.1.0", Date: day},
	}}
	want := "# Changelog of lib\n\n" +
		"## [1.1.0](https://x/1.1.0) (2026-11-20) (pre-release)\n\n" +
		"### What's Changed\n* a change\n\n```\n# not a heading\n```\n\n**Full Changelog**: x\n\n" +
		"## [1.0.0](https://x/1.0.0) (2026-11-20)\n\n### Features\n\n- one\n\n" +
		"## [0.1.0](https://x/0.1.0) (2026-11-20)\n\n"
	if got := c.Markdown(); got != want {
		t.Errorf("Markdown =\n%s\nwant\n%s", got, want)
	}
	if got := (Changelog{Package: "lib", Note: "Why."}).Markdown(); got != "# Changelog of lib\n\nWhy.\n" {
		t.Errorf("empty = %q", got)
	}
}

func TestDemote(t *testing.T) {
	cases := map[string]string{
		"# Title\n## Sub":   "### Title\n#### Sub",
		"#### Deep":         "#### Deep",
		"#hashtag\n## Real": "#hashtag\n### Real",
		"###### Six\n# One": "###### Six\n### One",
	}
	for in, want := range cases {
		if got := demote(in, 3); got != want {
			t.Errorf("demote(%q) = %q, want %q", in, got, want)
		}
	}
}

type platform struct{ ok bool }

func (p platform) ReleaseLister(catalog.Package) (adapter.ReleaseLister, bool) { return lister{}, p.ok }

type lister struct{}

func (lister) Releases(context.Context, catalog.Repo) ([]adapter.Release, error) {
	return []adapter.Release{{Tag: "lib-v1.0.0", Published: day}}, nil
}

func TestEnv(t *testing.T) {
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	repo := catalog.Repo{GitHub: "acme/libs", URL: "https://github.com/acme/libs.git"}
	c := catalog.Catalog{
		Projects: []catalog.Project{{Name: "acme", Repo: repo}},
		Packages: []catalog.Package{
			{Name: "lib", Project: "acme", Repo: repo, Tag: catalog.DefaultTag},
			{Name: "tags", Project: "acme", Repo: repo, Tag: catalog.DefaultTag,
				Release: &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesNone, TagOnly: true}}},
		},
	}
	if err := st.SaveCatalog(ctx, c); err != nil {
		t.Fatal(err)
	}
	env := func(ok bool) Env {
		return Env{Store: st, Platform: func(catalog.Catalog) (Platform, error) { return platform{ok}, nil }}
	}
	if got, err := env(true).Changelog(ctx, "lib"); err != nil || len(got.Entries) != 1 || got.Note != "" {
		t.Errorf("lib = %+v %v", got, err)
	}
	if got, err := env(true).Changelog(ctx, "tags"); err != nil || len(got.Entries) != 0 || got.Note == "" {
		t.Errorf("a tag-only package = %+v %v, want a note", got, err)
	}
	if got, err := env(false).Changelog(ctx, "lib"); err != nil || got.Note == "" {
		t.Errorf("a repo without a lister = %+v %v, want a note", got, err)
	}
	if _, err := env(true).Changelog(ctx, "nope"); err != ErrUnknownPackage {
		t.Errorf("unknown package = %v", err)
	}
}
