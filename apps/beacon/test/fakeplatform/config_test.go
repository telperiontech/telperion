package main

import (
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/declare"
)

func TestConfigIsValidForBeacon(t *testing.T) {
	defer func(spec catalogSpec) { selected = spec }(selected)
	for name, spec := range catalogs {
		selected = spec
		f, err := declare.Parse([]byte(config("http://fake:8080", "/shared/app.pem")))
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		c, err := f.Resolve(declare.Env{
			Getenv:   func(k string) string { return map[string]string{"COOLIFY_TOKEN": "x"}[k] },
			ReadFile: func(string) ([]byte, error) { return []byte("key"), nil },
		})
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if len(c.Packages) != len(catalog()) {
			t.Errorf("%s: packages = %d, want %d", name, len(c.Packages), len(catalog()))
		}
	}
}

func TestTimeline(t *testing.T) {
	start := time.Now()
	now := start
	w := world{start: start, period: time.Minute, now: func() time.Time { return now }}
	p := catalog()[0]
	if got := len(w.versions(p)); got != p.base {
		t.Fatalf("versions at start = %d, want %d", got, p.base)
	}
	now = start.Add(5 * time.Minute)
	if got := len(w.versions(p)); got <= p.base {
		t.Errorf("no new versions after five minutes (%d)", got)
	}
	if _, ok := w.running(catalog()[20]); !ok {
		t.Error("an image service runs nothing")
	}
}

// svc-06's Coolify app runs "{version}-community"; the registry has both tags.
func TestEditionTag(t *testing.T) {
	defer func(spec catalogSpec) { selected = spec }(selected)
	selected = catalogs["rss"]
	f, err := declare.Parse([]byte(config("http://fake:8080", "/shared/app.pem")))
	if err != nil {
		t.Fatal(err)
	}
	c, err := f.Resolve(declare.Env{
		Getenv:   func(k string) string { return map[string]string{"COOLIFY_TOKEN": "x"}[k] },
		ReadFile: func(string) ([]byte, error) { return []byte("key"), nil },
	})
	if err != nil {
		t.Fatal(err)
	}
	pkg, _ := c.Package("svc-06")
	if got := pkg.ImageTags(); len(got) != 1 || got[0].Tag("1.2.0") != "1.2.0-community" {
		t.Errorf("svc-06 image tags = %q", got)
	}
	p, _ := find("svc-06")
	if v, ok := pkg.ImageTags()[0].Matcher().Version(p.imageTag(3)); !ok || v != version(3) {
		t.Errorf("svc-06 runs %q, read as %q %v", p.imageTag(3), v, ok)
	}
}
