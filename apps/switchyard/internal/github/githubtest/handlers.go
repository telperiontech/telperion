package githubtest

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
)

func (s *Server) listInstalls(w http.ResponseWriter, r *http.Request) {
	list := []map[string]any{}
	for _, in := range s.installs {
		if in.Removed {
			continue
		}
		one := map[string]any{"id": in.ID, "account": map[string]string{"login": in.Owner}, "permissions": map[string]string{"metadata": "read", "actions": "read"}}
		if in.Suspended {
			one["suspended_at"] = s.now().UTC().Format(time.RFC3339)
		}
		if in.NoActions {
			one["permissions"] = map[string]string{"metadata": "read"}
		}
		list = append(list, one)
	}
	writeJSON(w, list)
}

func (s *Server) mint(w http.ResponseWriter, r *http.Request) {
	in := s.find(r.PathValue("id"))
	if in == nil {
		http.NotFound(w, r)
		return
	}
	if in.Suspended {
		http.Error(w, `{"message": "This installation has been suspended"}`, http.StatusForbidden)
		return
	}
	token := fmt.Sprintf("made-up-%d-%d", in.ID, len(s.tokens))
	s.tokens[token] = in
	w.WriteHeader(http.StatusCreated)
	writeJSON(w, map[string]any{"token": token, "expires_at": time.Now().Add(time.Hour).UTC()})
}

// asInstall lets requests with a working token through, and counts them: an
// answer that is not modified is free.
func (s *Server) asInstall(next func(http.ResponseWriter, *http.Request, *Install)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		in := s.tokens[strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")]
		if in == nil || in.Removed || in.Suspended {
			http.Error(w, `{"message": "Bad credentials"}`, http.StatusUnauthorized)
			return
		}
		if !s.now().Before(in.Reset) {
			in.Used, in.Reset = 0, s.now().Add(time.Hour)
		}
		if in.Used >= in.Limit {
			in.limits(w)
			http.Error(w, `{"message": "API rate limit exceeded"}`, http.StatusForbidden)
			return
		}
		next(w, r, in)
	}
}

func (in *Install) limits(w http.ResponseWriter) {
	w.Header().Set("X-RateLimit-Limit", strconv.Itoa(in.Limit))
	w.Header().Set("X-RateLimit-Remaining", strconv.Itoa(max(in.Limit-in.Used, 0)))
	w.Header().Set("X-RateLimit-Reset", strconv.FormatInt(in.Reset.Unix(), 10))
}

// answer sends v with an ETag, or 304 to a client that has it.
func (in *Install) answer(w http.ResponseWriter, r *http.Request, v any) {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	etag := fmt.Sprintf(`W/"%x"`, sha256.Sum256(b))
	if r.Header.Get("If-None-Match") == etag {
		in.limits(w)
		w.WriteHeader(http.StatusNotModified)
		return
	}
	in.Used++
	in.limits(w)
	w.Header().Set("ETag", etag)
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(b)
}

func (s *Server) listRepos(w http.ResponseWriter, r *http.Request, in *Install) {
	list := []map[string]any{}
	for _, repo := range in.Repos {
		list = append(list, map[string]any{"id": repo.ID, "full_name": repo.Name, "archived": repo.Archived})
	}
	page, more := paged(r, list)
	if more {
		w.Header().Set("Link", `<https://api.github.com/next>; rel="next"`)
	}
	in.answer(w, r, map[string]any{"total_count": len(list), "repositories": page})
}

func (s *Server) listRuns(w http.ResponseWriter, r *http.Request, in *Install) {
	repo := in.repo(r)
	if repo == nil {
		http.NotFound(w, r)
		return
	}
	status, day := r.URL.Query().Get("status"), r.URL.Query().Get("created")
	runs := slices.Clone(repo.Runs)
	runs = slices.DeleteFunc(runs, func(run *Run) bool {
		return status != "" && run.Status != status || day != "" && run.Created.UTC().Format(time.DateOnly) != day
	})
	slices.SortFunc(runs, func(a, b *Run) int { return b.Created.Compare(a.Created) })
	page, _ := paged(r, runs)
	list := []map[string]any{}
	for _, run := range page {
		list = append(list, run.json(s.filler))
	}
	in.answer(w, r, map[string]any{"total_count": len(runs), "workflow_runs": list})
}

func (s *Server) getRun(w http.ResponseWriter, r *http.Request, in *Install) {
	if run := in.run(r); run != nil {
		in.answer(w, r, run.json(s.filler))
		return
	}
	http.NotFound(w, r)
}

func (s *Server) listJobs(w http.ResponseWriter, r *http.Request, in *Install) {
	run := in.run(r)
	if run == nil {
		http.NotFound(w, r)
		return
	}
	jobs := slices.Clone(run.Jobs)
	if r.URL.Query().Get("filter") != "all" {
		jobs = slices.DeleteFunc(jobs, func(j *Job) bool { return max(j.Attempt, 1) != run.attempt() })
	}
	page, _ := paged(r, jobs)
	list := []map[string]any{}
	for _, j := range page {
		list = append(list, j.json(in.repo(r).Name, run.ID, s.filler))
	}
	in.answer(w, r, map[string]any{"total_count": len(jobs), "jobs": list})
}

func (in *Install) repo(r *http.Request) *Repo {
	name := r.PathValue("owner") + "/" + r.PathValue("name")
	for _, repo := range in.Repos {
		if repo.Name == name {
			return repo
		}
	}
	return nil
}

func (in *Install) run(r *http.Request) *Run {
	if repo := in.repo(r); repo != nil {
		for _, run := range repo.Runs {
			if strconv.FormatInt(run.ID, 10) == r.PathValue("run") {
				return run
			}
		}
	}
	return nil
}

func paged[T any](r *http.Request, all []T) (page []T, more bool) {
	size, _ := strconv.Atoi(r.URL.Query().Get("per_page"))
	n, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, n = min(max(size, 1), 100), max(n, 1)
	from, to := min((n-1)*size, len(all)), min(n*size, len(all))
	return all[from:to], to < len(all)
}

func writeJSON(w http.ResponseWriter, v any) { _ = json.NewEncoder(w).Encode(v) }
