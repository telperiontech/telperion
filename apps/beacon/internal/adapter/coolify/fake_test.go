package coolify

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// fakeCoolify serves one application (app-1) the way Coolify 4.7 does: the
// deployment records carry no image tag, their logs name the image.
type fakeCoolify struct {
	tag, status string
	history     []fakeDeployment // newest first
	patches     []string         // image tags set
	started     int              // POST /deploy calls
}

type fakeDeployment struct {
	uuid, status, version string
}

func (f *fakeDeployment) record() map[string]any {
	logs, _ := json.Marshal([]map[string]any{
		{"command": nil, "output": "Starting deployment of ghcr.io/acme/svc:" + f.version + " to localhost.", "type": "stdout"},
		{"command": nil, "output": "Rolling update started.", "type": "stdout"},
	})
	return map[string]any{
		"deployment_uuid": f.uuid, "status": f.status, "commit": "HEAD", "docker_registry_image_tag": nil,
		"logs": string(logs), "deployment_url": "/project/p/application/app-1/deployment/" + f.uuid,
	}
}

func (f *fakeCoolify) runtime(t *testing.T) (Runtime, catalog.Deploy) {
	t.Helper()
	t.Setenv("COOLIFY_TEST_TOKEN", "c-token")
	srv := httptest.NewServer(http.HandlerFunc(f.serve))
	t.Cleanup(srv.Close)
	target := catalog.Target{Name: "main", Coolify: &catalog.Coolify{URL: srv.URL, Token: catalog.SecretRef{Env: "COOLIFY_TEST_TOKEN"}}}
	rt := Runtime{Client: platform.New("t", 5*time.Second), Targets: func(string) (catalog.Target, bool) { return target, true }}
	return rt, catalog.Deploy{Target: "main", Coolify: &catalog.CoolifyApp{App: "app-1"}}
}

func (f *fakeCoolify) serve(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Authorization") != "Bearer c-token" {
		http.Error(w, "no", http.StatusUnauthorized)
		return
	}
	reply := func(v any) { _ = json.NewEncoder(w).Encode(v) }
	route := r.Method + " " + r.URL.Path
	switch {
	case route == "GET /api/v1/applications/app-1":
		reply(map[string]any{"status": f.status, "docker_registry_image_tag": f.tag})
	case route == "PATCH /api/v1/applications/app-1":
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		f.tag = body["docker_registry_image_tag"]
		f.patches = append(f.patches, f.tag)
		reply(map[string]any{"uuid": "app-1"})
	case route == "GET /api/v1/deploy":
		http.Error(w, `{"message":"This endpoint has changed to a POST request."}`, http.StatusMethodNotAllowed)
	case route == "POST /api/v1/deploy":
		var body struct {
			UUID  string `json:"uuid"`
			Force *bool  `json:"force"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.UUID != "app-1" || body.Force == nil || *body.Force {
			http.Error(w, "want uuid app-1 and force false", http.StatusBadRequest)
			return
		}
		f.started++
		uuid := "dep-new-" + strconv.Itoa(f.started)
		f.history = append([]fakeDeployment{{uuid: uuid, status: "queued", version: f.tag}}, f.history...)
		reply(map[string]any{"deployments": []map[string]any{{"deployment_uuid": uuid}}})
	case route == "GET /api/v1/deployments/applications/app-1":
		skip, _ := strconv.Atoi(r.URL.Query().Get("skip"))
		take, _ := strconv.Atoi(r.URL.Query().Get("take"))
		page := []map[string]any{}
		for i := skip; i < len(f.history) && i < skip+take; i++ {
			page = append(page, f.history[i].record())
		}
		reply(map[string]any{"count": len(f.history), "deployments": page})
	case strings.HasPrefix(route, "GET /api/v1/deployments/"):
		for i := range f.history {
			if d := &f.history[i]; "GET /api/v1/deployments/"+d.uuid == route {
				reply(d.record())
				return
			}
		}
		http.NotFound(w, r)
	default:
		http.NotFound(w, r)
	}
}
