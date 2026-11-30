package coolify

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

func TestDeployLog(t *testing.T) {
	t.Setenv("COOLIFY_TEST_TOKEN", "tok")
	// The log as Coolify keeps it: a JSON array, stored as a string.
	entries, _ := json.Marshal([]map[string]any{
		{"command": nil, "output": "Starting deployment", "type": "stdout", "timestamp": "2026-01-01T10:00:00.000000Z", "hidden": false, "batch": 1},
		{"command": "docker pull ghcr.io/acme/app:1.5.0", "output": "pulled", "type": "stdout", "timestamp": "2026-01-01T10:00:02.000000Z", "hidden": true, "batch": 1},
		{"command": nil, "output": "health check failed", "type": "stderr", "timestamp": "2026-01-01T10:00:09.000000Z", "hidden": false, "batch": 2},
	})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer tok" {
			http.Error(w, "unauthenticated", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/v1/deployments/dep-1":
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "failed", "logs": string(entries)})
		case "/api/v1/deployments/dep-new":
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "queued", "logs": ""})
		case "/api/v1/deployments/dep-hidden": // a token without read:sensitive
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "in_progress"})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	target := catalog.Target{Name: "main", Coolify: &catalog.Coolify{URL: srv.URL, Token: catalog.SecretRef{Env: "COOLIFY_TEST_TOKEN"}}}
	rt := Runtime{Client: platform.New("t", 5*time.Second), Targets: func(string) (catalog.Target, bool) { return target, true }}
	d := catalog.Deploy{Target: "main", Coolify: &catalog.CoolifyApp{App: "app-1"}}
	ctx := context.Background()

	dl, err := rt.DeployLog(ctx, d, adapter.DeployRef{ID: "dep-1"})
	if err != nil || !dl.Done || dl.Status != "failed" || len(dl.Entries) != 3 {
		t.Fatalf("log = %+v %v", dl, err)
	}
	if e := dl.Entries[1]; e.Command != "docker pull ghcr.io/acme/app:1.5.0" || !e.Hidden || e.Stream != "stdout" ||
		!e.At.Equal(time.Date(2026, 1, 1, 10, 0, 2, 0, time.UTC)) {
		t.Errorf("second entry = %+v", e)
	}
	if e := dl.Entries[2]; e.Stream != "stderr" || e.Command != "" || e.Output != "health check failed" {
		t.Errorf("third entry = %+v", e)
	}
	if dl, err := rt.DeployLog(ctx, d, adapter.DeployRef{ID: "dep-new"}); err != nil || dl.Done || len(dl.Entries) != 0 {
		t.Errorf("a queued deployment = %+v %v", dl, err)
	}
	if _, err := rt.DeployLog(ctx, d, adapter.DeployRef{ID: "dep-hidden"}); !errors.Is(err, adapter.ErrLogHidden) {
		t.Errorf("an answer without logs = %v, want ErrLogHidden", err)
	}
	if _, err := rt.DeployLog(ctx, d, adapter.DeployRef{}); !errors.Is(err, adapter.ErrNoLog) {
		t.Errorf("an adopted deployment = %v, want ErrNoLog", err)
	}
}
