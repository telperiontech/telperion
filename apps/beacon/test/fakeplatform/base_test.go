package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubworkflow"
	beacon "github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// TestBaseStates: Beacon's checker reads each state of the fake base
// workflow as the state it stands for.
func TestBaseStates(t *testing.T) {
	w := world{start: time.Now(), period: time.Minute, now: time.Now}
	mux := http.NewServeMux()
	routeGitHub(mux, w)
	routeBase(mux, w)
	routeCompare(mux)
	routeWrites(mux, "http://fake")
	srv := httptest.NewServer(mux)
	defer srv.Close()

	pkg := beacon.Package{Name: "svc", Repo: beacon.Repo{GitHub: "telperiontech/telperion"}}
	req := beacon.Requirement{GitHubActions: &beacon.GitHubActions{Workflow: baseWorkflowFile}}
	want := map[string]model.State{
		"success": model.OK, "untouched": model.OK, "queued": model.Pending, "in_progress": model.Pending,
		"expected": model.Pending, "failure": model.Failed,
	}
	for state, st := range want {
		resp, err := http.Post(srv.URL+"/fake/base?state="+state, "", nil)
		if err != nil || resp.StatusCode != http.StatusOK {
			t.Fatalf("set %s: %v %v", state, resp, err)
		}
		_ = resp.Body.Close()
		api := githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL + "/api", Tokens: adapter.Anonymous{}}
		c, err := githubworkflow.New(api).Check(context.Background(), pkg, req, "main", mainHead)
		if err != nil || c.State != st || c.Expected != (state == "expected") {
			t.Errorf("%s: check = %+v %v, want %s", state, c, err, st)
		}
	}
}
