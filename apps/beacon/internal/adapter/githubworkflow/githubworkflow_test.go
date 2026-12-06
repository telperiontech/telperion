package githubworkflow

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

const baseWorkflow = `name: base
on:
  push:
    branches: [main]
    paths: [pnpm-lock.yaml, '**/package.json']
  workflow_dispatch:
jobs: {}
`

// sha is a fake 40-character commit.
func sha(name string) string { return strings.Repeat(name, 40)[:40] }

// fakeGitHub serves one workflow file, its runs and compares.
type fakeGitHub struct {
	workflow string
	runs     []run                 // newest first
	compares map[string]comparison // "base...head" → answer
	listed   atomic.Int64          // runs lists answered with a body
	notMod   atomic.Int64          // runs lists answered 304
	compared atomic.Int64
}

func (f *fakeGitHub) serve(t *testing.T) *httptest.Server {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/repos/example-org/app/contents/.github/workflows/publish-base.yml":
			_ = json.NewEncoder(w).Encode(map[string]string{
				"encoding": "base64", "sha": "blob", "content": base64.StdEncoding.EncodeToString([]byte(f.workflow)),
			})
		case r.URL.Path == "/repos/example-org/app/actions/workflows/publish-base.yml/runs":
			if r.URL.Query().Get("branch") != "main" || r.URL.Query().Get("event") != "" {
				http.Error(w, "bad query "+r.URL.RawQuery, http.StatusBadRequest)
				return
			}
			b, _ := json.Marshal(runPage{Runs: f.runs})
			etag := fmt.Sprintf(`"%x"`, len(b))
			if r.Header.Get("If-None-Match") == etag {
				f.notMod.Add(1)
				w.WriteHeader(http.StatusNotModified)
				return
			}
			f.listed.Add(1)
			w.Header().Set("ETag", etag)
			_, _ = w.Write(b)
		case strings.HasPrefix(r.URL.Path, "/repos/example-org/app/compare/"):
			cmp, ok := f.compares[strings.TrimPrefix(r.URL.Path, "/repos/example-org/app/compare/")]
			if !ok {
				http.NotFound(w, r)
				return
			}
			f.compared.Add(1)
			_ = json.NewEncoder(w).Encode(cmp)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func (f *fakeGitHub) checker(t *testing.T) *Checker {
	srv := f.serve(t)
	return New(githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: adapter.Anonymous{}})
}

func ahead(files []string, commits ...string) comparison {
	cmp := comparison{Status: "ahead"}
	for _, c := range commits {
		cmp.Commits = append(cmp.Commits, struct {
			SHA string `json:"sha"`
		}{c})
	}
	for _, f := range files {
		cmp.Files = append(cmp.Files, struct {
			Filename string `json:"filename"`
		}{f})
	}
	return cmp
}

func success(commit string) run {
	return run{ID: 1, HeadSHA: commit, Event: "push", Status: "completed", Conclusion: "success", HTMLURL: "https://github.example.com/run/" + commit[:3]}
}

func check(t *testing.T, f *fakeGitHub, commit string) model.Check {
	t.Helper()
	pkg := catalog.Package{Name: "app-api", Repo: catalog.Repo{GitHub: "example-org/app"}}
	req := catalog.Requirement{GitHubActions: &catalog.GitHubActions{Workflow: "publish-base.yml"}}
	c, err := f.checker(t).Check(context.Background(), pkg, req, "main", commit)
	if err != nil {
		t.Fatal(err)
	}
	if c.Workflow != "publish-base.yml" {
		t.Errorf("workflow = %q", c.Workflow)
	}
	return c
}

func TestCheck(t *testing.T) {
	a, b, c := sha("a"), sha("b"), sha("c")
	lock := []string{"pnpm-lock.yaml", "src/x.ts"}
	cases := []struct {
		name   string
		runs   []run
		cmp    map[string]comparison
		commit string
		state  model.State
		detail string
		sha    string
		expect bool
	}{
		{name: "built at the commit", runs: []run{success(c)}, commit: c, state: model.OK, detail: "built at ccccccc", sha: c},
		{name: "identical", runs: []run{success(a)}, cmp: map[string]comparison{a + "..." + c: {Status: "identical"}},
			commit: c, state: model.OK, detail: "built at ccccccc", sha: a},
		{name: "unrelated files: not triggered", runs: []run{success(a)},
			cmp:    map[string]comparison{a + "..." + c: ahead([]string{"src/x.ts", "README.md"}, b, c)},
			commit: c, state: model.OK, detail: "no changes to its paths since aaaaaaa", sha: a},
		{name: "running for the commit", runs: []run{{HeadSHA: c, Event: "push", Status: "in_progress", HTMLURL: "u"}, success(a)},
			cmp: map[string]comparison{a + "..." + c: ahead(lock, c)}, commit: c, state: model.Pending, detail: "in progress for ccccccc", sha: c},
		{name: "not started yet", runs: []run{success(a)}, cmp: map[string]comparison{a + "..." + c: ahead(lock, c)},
			commit: c, state: model.Pending, detail: "expected a run for ccccccc, none started yet", sha: c, expect: true},
		{name: "an earlier commit's run is going (race)", runs: []run{{HeadSHA: b, Event: "push", Status: "queued"}, success(a)},
			cmp: map[string]comparison{a + "..." + c: ahead(lock, b, c)}, commit: c, state: model.Pending, detail: "queued for bbbbbbb", sha: b},
		{name: "the newest run failed", runs: []run{{HeadSHA: b, Event: "push", Status: "completed", Conclusion: "failure"}, success(a)},
			cmp: map[string]comparison{a + "..." + c: ahead(lock, b, c)}, commit: c, state: model.Failed, detail: "failed for bbbbbbb", sha: b},
		{name: "cancelled", runs: []run{{HeadSHA: c, Event: "push", Status: "completed", Conclusion: "cancelled"}, success(a)},
			cmp: map[string]comparison{a + "..." + c: ahead(lock, c)}, commit: c, state: model.Failed, detail: "failed for ccccccc (cancelled)", sha: c},
		{name: "a success after a failure", runs: []run{success(c), {HeadSHA: b, Event: "push", Status: "completed", Conclusion: "failure"}},
			commit: c, state: model.OK, detail: "built at ccccccc", sha: c},
		{name: "workflow_dispatch counts", runs: []run{{HeadSHA: c, Event: "workflow_dispatch", Status: "completed", Conclusion: "success"}},
			commit: c, state: model.OK, detail: "built at ccccccc", sha: c},
		{name: "pull request runs do not count", runs: []run{{HeadSHA: c, Event: "pull_request", Status: "completed", Conclusion: "success"}, success(a)},
			cmp: map[string]comparison{a + "..." + c: ahead(lock, c)}, commit: c, state: model.Pending, sha: c, expect: true,
			detail: "expected a run for ccccccc, none started yet"},
		{name: "300 files: cut, counts as touching", runs: []run{success(a)},
			cmp:    map[string]comparison{a + "..." + c: ahead(manyFiles(maxFiles), c)},
			commit: c, state: model.Pending, detail: "expected a run for ccccccc, none started yet", sha: c, expect: true},
		{name: "diverged", runs: []run{success(a)}, cmp: map[string]comparison{a + "..." + c: {Status: "diverged"}},
			commit: c, state: model.Failed, detail: "was last built at aaaaaaa, which is not in the history of ccccccc", sha: a},
		{name: "no successful run", runs: []run{{HeadSHA: a, Event: "push", Status: "completed", Conclusion: "failure"}},
			commit: c, state: model.Failed, detail: "has no successful run on main", sha: c},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := check(t, &fakeGitHub{workflow: baseWorkflow, runs: tc.runs, compares: tc.cmp}, tc.commit)
			if got.State != tc.state || got.Detail != tc.detail || got.SHA != tc.sha || got.Expected != tc.expect {
				t.Errorf("check = %+v, want %s %q at %s (expected %v)", got, tc.state, tc.detail, tc.sha[:7], tc.expect)
			}
		})
	}
}

func manyFiles(n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = fmt.Sprintf("src/f%d.ts", i)
	}
	return out
}

func TestCheckWithoutPushTrigger(t *testing.T) {
	f := &fakeGitHub{workflow: "on:\n  push:\n    branches: [release]\njobs: {}\n"}
	if got := check(t, f, sha("c")); got.State != model.OK || got.Detail != "does not run on pushes to main" {
		t.Errorf("check = %+v", got)
	}
	if f.listed.Load() != 0 {
		t.Error("the runs were listed for a workflow that does not run on the branch")
	}
}

// TestCheckIsConditional: the runs list is asked with its ETag (a 304 answers
// with the kept list), and a compare of two commits is read once.
func TestCheckIsConditional(t *testing.T) {
	a, c := sha("a"), sha("c")
	f := &fakeGitHub{workflow: baseWorkflow, runs: []run{success(a)}, compares: map[string]comparison{a + "..." + c: ahead([]string{"README.md"}, c)}}
	ck := f.checker(t)
	pkg := catalog.Package{Name: "app-api", Repo: catalog.Repo{GitHub: "example-org/app"}}
	req := catalog.Requirement{GitHubActions: &catalog.GitHubActions{Workflow: "publish-base.yml"}}
	for range 3 {
		got, err := ck.Check(context.Background(), pkg, req, "main", c)
		if err != nil || got.State != model.OK {
			t.Fatalf("check = %+v %v", got, err)
		}
	}
	if f.listed.Load() != 1 || f.notMod.Load() != 2 || f.compared.Load() != 1 {
		t.Errorf("listed %d, not modified %d, compared %d", f.listed.Load(), f.notMod.Load(), f.compared.Load())
	}

	// A cache that started over asks again without the ETag.
	ck.runPages = conditional[runPage]{}
	if got, err := ck.Check(context.Background(), pkg, req, "main", c); err != nil || got.State != model.OK {
		t.Fatalf("after the cache started over: %+v %v", got, err)
	}
	if f.listed.Load() != 2 {
		t.Errorf("listed %d after a 304 without a kept answer, want 2", f.listed.Load())
	}
}
