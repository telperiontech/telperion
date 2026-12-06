package main

import (
	"fmt"
	"net/http"
	"strings"
)

// message is the fake commit i's message, for release notes.
func message(i int, scope string) string {
	switch i % 4 {
	case 0:
		return fmt.Sprintf("feat(%s): add a helper (#%d)", scope, 100+i)
	case 1:
		return fmt.Sprintf("fix(%s): handle an empty input", scope)
	case 2:
		return "chore: update the dependencies"
	}
	return fmt.Sprintf("perf(%s): cache the parsed value (#%d)", scope, 100+i)
}

// routeCompare: unreleased changes, the commits of release notes and the
// files the base workflow's check reads. Each package is a few commits ahead
// of its latest tag; libraries (which have a path) see some of them.
func routeCompare(mux *http.ServeMux) {
	commits := func(n int, scope string) []map[string]any {
		out := make([]map[string]any, 0, n)
		for i := range n {
			out = append(out, map[string]any{"sha": fmt.Sprintf("%040x", 0xc0de00+i), "commit": map[string]string{"message": message(i, scope)}})
		}
		return out
	}
	mux.HandleFunc("GET /api/repos/{owner}/{repo}/compare/{basehead}", func(rw http.ResponseWriter, r *http.Request) {
		base, _, _ := strings.Cut(r.PathValue("basehead"), "...")
		n := len(base) % 5
		if r.URL.Query().Get("page") > "1" {
			writeJSON(rw, r, map[string]any{"ahead_by": n, "total_commits": n, "commits": []any{}})
			return
		}
		writeJSON(rw, r, map[string]any{
			"status": "ahead", "ahead_by": n, "total_commits": n, "commits": commits(n, r.PathValue("repo")), "files": changedFiles(base),
		})
	})
	mux.HandleFunc("GET /api/repos/{owner}/{repo}/commits", func(rw http.ResponseWriter, r *http.Request) {
		path := r.URL.Query().Get("path")
		if r.URL.Query().Get("page") > "1" {
			writeJSON(rw, r, []any{})
			return
		}
		writeJSON(rw, r, commits(len(path)%3, path[strings.LastIndex(path, "/")+1:]))
	})
}
