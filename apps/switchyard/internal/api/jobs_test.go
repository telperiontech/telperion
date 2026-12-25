package api

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/decisions"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

// withJobs is a server that knows one running, two waiting and three finished
// jobs of the repo acme/secret-plans.
func withJobs(t *testing.T) (http.Handler, http.Handler) {
	t.Helper()
	ctx, now := context.Background(), time.Now()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	if _, err := st.WatchRepo(ctx, 7, "acme/secret-plans"); err != nil {
		t.Fatal(err)
	}
	places := match.New([]match.Machine{{Name: "laptop", Labels: []string{"self-hosted", "laptop-box"}}, {Name: "router", Labels: []string{"self-hosted", "router"}, Router: true}})
	board := jobs.NewBoard(places, []jobs.Source{{Owner: "acme", Repos: 1, Read: now.Add(-20 * time.Minute), Problem: "GitHub is away"}}, nil, now.Add(-time.Hour))
	job := func(id int64, status jobs.Status, conclusion, label string, minutesAgo int) jobs.Job {
		j := jobs.Job{ID: id, RunID: id, Attempt: 1, RepoID: 7, Repo: "acme/secret-plans", Name: "build", Labels: []string{"self-hosted", label},
			Status: status, Conclusion: conclusion, Created: now.Add(-time.Duration(minutesAgo) * time.Minute)}
		if status != jobs.Queued {
			j.Runner, j.Group, j.Started = "runner-1", "Default", j.Created
		}
		if j.Ended() {
			j.Completed = j.Created.Add(time.Minute)
		}
		return j
	}
	read := []jobs.Job{
		job(1, jobs.Running, "", "laptop-box", 5), job(2, jobs.Queued, "", "gpu", 10), job(3, jobs.Queued, "", "laptop-box", 30),
		job(4, jobs.Completed, "success", "laptop-box", 40), job(5, jobs.Completed, "timed_out", "laptop-box", 50),
		job(6, jobs.Completed, "success", "router", 45), job(7, jobs.Running, "", "router", 1),
		job(8, jobs.Completed, "success", "laptop-box", 600), // before the server's start
	}
	ended, err := st.SaveJobs(ctx, read)
	if err != nil {
		t.Fatal(err)
	}
	board.Update(read, ended)
	reg := machines.New(machines.Options{Names: []string{"laptop"}})
	said := &decisions.Log{}
	return NewAdmin(AdminOptions{
		Registry: reg, Jobs: board, Decisions: said, History: st, Log: slog.New(slog.DiscardHandler), UI: http.NotFoundHandler(),
		Auth: &session.Auth{Password: password, Key: []byte("key"), Cookie: "s", AllowBasic: true},
	}), NewInternal(InternalOptions{Registry: reg, Jobs: board, Decisions: said, Version: "1.2.3"})
}

func ids(views []JobView) (out []int64) {
	for _, v := range views {
		out = append(out, v.ID)
	}
	return out
}

func equal(a []int64, b ...int64) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestJobsNow(t *testing.T) {
	h, _ := withJobs(t)
	var now Now
	if err := json.Unmarshal(call(h, http.MethodGet, "/api/machines", "", admin).Body.Bytes(), &now); err != nil {
		t.Fatal(err)
	}
	if !equal(ids(now.Jobs.Running), 1) || !equal(ids(now.Jobs.Queued), 3, 2) {
		t.Errorf("running %v, queued %v; want 1 without the router's, and the longest wait first", ids(now.Jobs.Running), ids(now.Jobs.Queued))
	}
	if now.Jobs.Queued[1].Place != match.Unknown || now.Jobs.Queued[0].Started != nil || now.Jobs.GitHub[0].Problem == "" {
		t.Errorf("jobs = %+v", now.Jobs)
	}
	if got := call(newFixture().admin, http.MethodGet, "/api/machines", "", admin).Body.String(); strings.Contains(got, "jobs") {
		t.Errorf("without github: %s", got)
	}
	if got := call(newFixture().admin, http.MethodGet, "/api/jobs", "", admin).Code; got != http.StatusNotFound {
		t.Errorf("history without github = %d", got)
	}
}

// A waiting job says why it waits, and what runner-route said of it.
func TestWhyAJobWaits(t *testing.T) {
	h, internal := withJobs(t)
	if got := call(internal, http.MethodPost, "/decisions", decision).Code; got != http.StatusNoContent {
		t.Fatalf("decision = %d", got)
	}
	var now Now
	if err := json.Unmarshal(call(h, http.MethodGet, "/api/machines", "", admin).Body.Bytes(), &now); err != nil {
		t.Fatal(err)
	}
	laptop, gpu := now.Jobs.Queued[0], now.Jobs.Queued[1]
	if laptop.Routed == nil || laptop.Routed.Reason != "all busy" || len(laptop.Routed.Needs) != 2 || laptop.Waits != nil {
		t.Errorf("job 3 = %+v", laptop)
	}
	if gpu.Routed != nil || gpu.Waits == nil || !strings.Contains(gpu.Waits.Text, "none of the machines") {
		t.Errorf("job 2 = %+v", gpu)
	}
	if now.Jobs.Running[0].Waits != nil {
		t.Error("a running job waits")
	}
}

func TestHistory(t *testing.T) {
	h, _ := withJobs(t)
	for query, want := range map[string][]int64{
		"":                          {4, 5, 8},
		"?machine=router":           {6},
		"?machine=unknown":          {},
		"?result=failure":           {5},
		"?repo=acme/secret-plans":   {4, 5, 8},
		"?repo=acme/other":          {},
		"?pageSize=2&page=2":        {8},
		"?pageSize=0&page=-1":       {4, 5, 8},
		"?page=9999999999999999999": {4, 5, 8},
	} {
		w := call(h, http.MethodGet, "/api/jobs"+query, "", admin)
		var page jobPage
		if err := json.Unmarshal(w.Body.Bytes(), &page); err != nil || w.Code != http.StatusOK || !equal(ids(page.Items), want...) {
			t.Errorf("%s = %d %v, want %v", query, w.Code, ids(page.Items), want)
		}
	}
	if got := call(h, http.MethodGet, "/api/jobs?result=lost", "", admin).Code; got != http.StatusBadRequest {
		t.Errorf("an unknown result = %d", got)
	}
	if got := call(h, http.MethodGet, "/api/jobs", "").Code; got != http.StatusUnauthorized {
		t.Errorf("without a session = %d", got)
	}
	if got := call(h, http.MethodGet, "/api/jobs/filters", "", admin).Body.String(); !strings.Contains(got, `"machines":["laptop","router","hosted","unknown"]`) || !strings.Contains(got, "secret-plans") {
		t.Errorf("filters = %s", got)
	}
}

func TestJobMetrics(t *testing.T) {
	_, internal := withJobs(t)
	body := call(internal, http.MethodGet, "/metrics", "").Body.String()
	for _, want := range []string{
		`switchyard_jobs_queued{machine="laptop"} 1`, `switchyard_jobs_queued{machine="unknown"} 1`, `switchyard_jobs_queued{machine="hosted"} 0`,
		`switchyard_oldest_queued_seconds{machine="hosted"} 0`, `switchyard_oldest_queued_seconds{machine="laptop"} 180`,
		`switchyard_jobs_total{machine="laptop",conclusion="success"} 1`, `switchyard_jobs_total{machine="laptop",conclusion="timed_out"} 1`,
		"switchyard_github_last_success_seconds 120",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("no %s in\n%s", want, body)
		}
	}
	if strings.Contains(body, "secret-plans") || strings.Contains(body, "acme") || strings.Contains(body, `jobs_total{machine="router"`) {
		t.Errorf("a repo, an owner or the router's jobs are in\n%s", body)
	}
}
