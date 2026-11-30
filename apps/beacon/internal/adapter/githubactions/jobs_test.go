package githubactions

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// jobs is a trimmed answer of GET /repos/{o}/{r}/actions/runs/{id}/jobs.
const jobs = `{"total_count": 2, "jobs": [
  {"id": 11, "run_id": 77, "run_attempt": 1, "name": "build", "status": "in_progress", "conclusion": null,
   "started_at": "2026-01-01T10:00:05Z", "completed_at": null, "html_url": "https://ci/77/job/11",
   "steps": [
     {"name": "Set up job", "status": "completed", "conclusion": "success", "number": 1,
      "started_at": "2026-01-01T10:00:05Z", "completed_at": "2026-01-01T10:00:07Z"},
     {"name": "Run npm publish", "status": "in_progress", "conclusion": null, "number": 2,
      "started_at": "2026-01-01T10:00:07Z", "completed_at": null}
   ]},
  {"id": 12, "run_id": 77, "run_attempt": 1, "name": "deploy", "status": "queued", "conclusion": null,
   "started_at": null, "completed_at": null, "html_url": "https://ci/77/job/12", "steps": []}
]}`

func TestJobs(t *testing.T) {
	asks := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/repos/acme/libs/actions/runs/77/jobs" {
			http.NotFound(w, r)
			return
		}
		asks++
		if r.Header.Get("If-None-Match") == `"j1"` {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"j1"`)
		_, _ = w.Write([]byte(jobs))
	}))
	defer srv.Close()
	pkg := catalog.Package{
		Name: "js-utils", Repo: catalog.Repo{GitHub: "acme/libs"},
		CI: &catalog.CI{GitHubActions: &catalog.GitHubActions{Workflow: "js-utils.publish.yml"}},
	}
	ci := CI{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: adapter.Anonymous{}}}
	ctx := context.Background()

	got, err := ci.Jobs(ctx, pkg, "77")
	if err != nil || len(got) != 2 {
		t.Fatalf("jobs = %+v %v", got, err)
	}
	build := got[0]
	if build.ID != "11" || build.Run != "77" || build.Attempt != 1 || build.State() != model.Pending ||
		!build.Started.Equal(time.Date(2026, 1, 1, 10, 0, 5, 0, time.UTC)) || !build.Completed.IsZero() || len(build.Steps) != 2 {
		t.Errorf("build = %+v", build)
	}
	if s := build.Steps[0]; s.Name != "Set up job" || s.Conclusion != "success" || s.Completed.IsZero() {
		t.Errorf("first step = %+v", s)
	}
	if q := got[1]; q.Status != "queued" || !q.Started.IsZero() || q.Steps == nil {
		t.Errorf("queued job = %+v (no start, an empty step list)", q)
	}

	if _, err := ci.Jobs(ctx, pkg, "77"); !errors.Is(err, platform.ErrNotModified) {
		t.Errorf("second ask = %v, want not modified", err)
	}
	if _, err := ci.Jobs(ctx, pkg, "../../x"); err == nil || asks != 2 {
		t.Errorf("a run id that is not a number = %v (asks %d), want refused without a request", err, asks)
	}
}
