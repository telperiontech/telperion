package main

import (
	"net/http"
	"strings"
	"sync"
	"time"
)

// The image packages require publish-base.yml (the base image their
// Dockerfiles start FROM), so a release of one checks it before tagging.
// Its state is set with POST /fake/base?state=…, to see each case in the
// preview and the run:
//
//	success     its last run built the branch head (ok)
//	untouched   it built an older commit; the files since do not match its paths (ok)
//	queued      a run for the head is queued (pending)
//	in_progress a run for the head is running (pending)
//	expected    the head changed pnpm-lock.yaml and no run started (pending, then failed after ExpectTimeout)
//	failure     the run for the head failed (failed)
const baseWorkflowFile = "publish-base.yml"

const baseWorkflowYAML = `name: base image
on:
  push:
    branches: [main]
    paths: [pnpm-lock.yaml, '**/package.json', Dockerfile.base]
  workflow_dispatch:
jobs:
  build:
    runs-on: ubuntu-latest
    steps: [{ run: echo build }]
`

var (
	mainHead = strings.Repeat("a", 40) // the head of main
	// older commits the base was built at: lock touches its paths, readme does not
	lockBase   = strings.Repeat("b", 40)
	readmeBase = strings.Repeat("c", 40)
)

var baseStates = map[string]bool{"success": true, "untouched": true, "queued": true, "in_progress": true, "expected": true, "failure": true}

// base is the fake base workflow's state.
type base struct {
	mu    sync.Mutex
	state string
}

func (b *base) get() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.state
}

// runs are the workflow's runs on main for the state, newest first.
func (b *base) runs(now time.Time) []map[string]any {
	run := func(id int, sha, status, conclusion string) map[string]any {
		return map[string]any{
			"id": id, "head_sha": sha, "head_branch": "main", "event": "push", "status": status, "conclusion": conclusion,
			"html_url": "https://ci.example.com/base/" + sha[:7], "created_at": now.Add(-time.Duration(id) * time.Minute),
		}
	}
	switch b.get() {
	case "untouched":
		return []map[string]any{run(1, readmeBase, "completed", "success")}
	case "queued", "in_progress":
		return []map[string]any{run(1, mainHead, b.get(), ""), run(2, lockBase, "completed", "success")}
	case "expected":
		return []map[string]any{run(1, lockBase, "completed", "success")}
	case "failure":
		return []map[string]any{run(1, mainHead, "completed", "failure"), run(2, lockBase, "completed", "success")}
	}
	return []map[string]any{run(1, mainHead, "completed", "success")}
}

// changedFiles are the files a compare from a commit to the head changes.
func changedFiles(from string) []map[string]string {
	name := "src/index.ts"
	switch from {
	case lockBase:
		name = "pnpm-lock.yaml"
	case readmeBase:
		name = "README.md"
	}
	return []map[string]string{{"filename": name}}
}

// routeBase serves the base workflow's runs and takes its state.
func routeBase(mux *http.ServeMux, w world) {
	b := &base{state: "success"}
	mux.HandleFunc("GET /api/repos/{owner}/{repo}/actions/workflows/"+baseWorkflowFile+"/runs", func(rw http.ResponseWriter, r *http.Request) {
		runs := b.runs(w.now())
		writeJSON(rw, r, map[string]any{"total_count": len(runs), "workflow_runs": runs})
	})
	mux.HandleFunc("POST /fake/base", func(rw http.ResponseWriter, r *http.Request) {
		state := r.URL.Query().Get("state")
		if !baseStates[state] {
			http.Error(rw, "state: success, untouched, queued, in_progress, expected or failure", http.StatusBadRequest)
			return
		}
		b.mu.Lock()
		b.state = state
		b.mu.Unlock()
		_, _ = rw.Write([]byte(state + "\n"))
	})
}
