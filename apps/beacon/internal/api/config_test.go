package api

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/declare"
)

// getConfig calls the admin API as the admin and returns the answer.
func getConfig(t *testing.T, url string) (*http.Response, []byte) {
	t.Helper()
	req, _ := http.NewRequest(http.MethodGet, url, nil)
	req.SetBasicAuth("admin", "a long admin password")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp, b
}

func TestStoredConfig(t *testing.T) {
	srv, _, _ := newServer(t)
	saveRecipe(t, srv.URL, "calm-only")

	resp, b := getConfig(t, srv.URL+"/api/config")
	var got StoredConfig
	if err := json.Unmarshal(b, &got); err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("config = %d %s", resp.StatusCode, b)
	}
	if !strings.Contains(got.YAML, "calm:") || !strings.Contains(got.YAML, "name: calm-only") {
		t.Errorf("yaml lacks the package or the UI recipe:\n%s", got.YAML)
	}
	if len(got.UIRecipes) != 1 || got.UIRecipes[0] != "calm-only" {
		t.Errorf("ui recipes = %v", got.UIRecipes)
	}
	if _, err := declare.Parse([]byte(got.YAML)); err != nil {
		t.Errorf("the exported YAML does not parse: %v", err)
	}

	resp, b = getConfig(t, srv.URL+"/api/config.yaml")
	if resp.StatusCode != http.StatusOK || string(b) != got.YAML ||
		resp.Header.Get("Content-Disposition") != `attachment; filename="beacon.yaml"` {
		t.Errorf("download = %d %q %s", resp.StatusCode, resp.Header.Get("Content-Disposition"), b)
	}
}

func TestConfigFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "beacon.yaml")
	srv, _, st, _ := newServersWith(t, nil, func(o *Options) { o.ConfigFile = path })
	t.Setenv("BEACON_TEST_KEY", "s3cret-private-key")

	// The stored config plus a GitHub App, applied as at start.
	_, export := getConfig(t, srv.URL+"/api/config.yaml")
	stored := "github:\n  app_id: 1\n  private_key_env: BEACON_TEST_KEY\n" + string(export)
	f, err := declare.Parse([]byte(stored))
	if err != nil {
		t.Fatal(err)
	}
	c, err := f.Resolve(declare.OSEnv())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := declare.Apply(context.Background(), st, c, false); err != nil {
		t.Fatal(err)
	}

	// The file as applied: no pending changes, comments kept, no secret values.
	writeFile(t, path, stored+"# a comment kept as written\n")
	got := configFile(t, srv.URL)
	if got.Error != "" || len(got.Changes) != 0 || !strings.Contains(got.YAML, "# a comment kept as written") || got.Path != path {
		t.Errorf("unchanged file = %+v", got)
	}
	if _, b := getConfig(t, srv.URL+"/api/config"); strings.Contains(string(b), "s3cret") || !strings.Contains(string(b), "BEACON_TEST_KEY") {
		t.Errorf("stored config shows a secret value or lacks its reference: %s", b)
	}

	// A package renamed in the file: the next start would add one and remove one.
	writeFile(t, path, strings.Replace(stored, "stuck:", "stuck-renamed:", 1))
	got = configFile(t, srv.URL)
	if got.Error != "" || len(got.Changes) != 2 || got.Changes[0].String() != "- package stuck" || got.Changes[1].String() != "+ package stuck-renamed" {
		t.Errorf("changed file = %+v", got)
	}

	// An invalid file: shown as written, with the error.
	writeFile(t, path, "projects: [\nunknown_key: 1\n")
	got = configFile(t, srv.URL)
	if got.Error == "" || len(got.Changes) != 0 || !strings.Contains(got.YAML, "unknown_key") {
		t.Errorf("invalid file = %+v", got)
	}

	// A missing file.
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if got = configFile(t, srv.URL); got.Error == "" || got.YAML != "" {
		t.Errorf("missing file = %+v", got)
	}
}

func TestConfigFileNotSet(t *testing.T) {
	srv, _, _ := newServer(t)
	if resp, b := getConfig(t, srv.URL+"/api/config/file"); resp.StatusCode != http.StatusNotFound {
		t.Errorf("no BEACON_CONFIG = %d %s", resp.StatusCode, b)
	}
}

func configFile(t *testing.T, base string) FileConfig {
	t.Helper()
	resp, b := getConfig(t, base+"/api/config/file")
	var got FileConfig
	if err := json.Unmarshal(b, &got); err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("config file = %d %s", resp.StatusCode, b)
	}
	return got
}

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}

func saveRecipe(t *testing.T, base, name string) {
	t.Helper()
	req, _ := http.NewRequest(http.MethodPut, base+"/api/recipes/"+name,
		strings.NewReader(`{"steps": [{"key": "calm", "type": "release", "package": "calm", "version": "2.0.0"}]}`))
	req.SetBasicAuth("admin", "a long admin password")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save recipe = %d", resp.StatusCode)
	}
}
