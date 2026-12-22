// Package githubtest is a small GitHub for tests: Apps with installations,
// their repos, runs and jobs, with paging, ETags and a rate limit as GitHub
// has them. It takes any private key.
package githubtest

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Server answers GitHub's API. Change its state only inside Do.
type Server struct {
	mu       sync.Mutex
	mux      *http.ServeMux
	now      func() time.Time
	installs []*Install
	tokens   map[string]*Install
	log      []Request
	fail     func(path string) int
	header   http.Header
	filler   string
}

// Install is the App on one account.
type Install struct {
	ID        int64
	Owner     string
	Suspended bool
	NoActions bool // the App was not granted Actions: read
	Removed   bool // uninstalled; its tokens stop working
	Repos     []*Repo
	// The rate limit: of Limit requests, Used since the last Reset.
	Limit, Used int
	Reset       time.Time
}

// Request is one request the server got.
type Request struct {
	Path string // with the query
	Code int    // of the answer
}

// New returns a server without installations. now is its clock.
func New(now func() time.Time) *Server {
	s := &Server{now: now, mux: http.NewServeMux(), tokens: map[string]*Install{}, fail: func(string) int { return 0 }, header: http.Header{}}
	s.mux.HandleFunc("GET /app/installations", s.listInstalls)
	s.mux.HandleFunc("POST /app/installations/{id}/access_tokens", s.mint)
	s.mux.HandleFunc("GET /installation/repositories", s.asInstall(s.listRepos))
	s.mux.HandleFunc("GET /repos/{owner}/{name}/actions/runs", s.asInstall(s.listRuns))
	s.mux.HandleFunc("GET /repos/{owner}/{name}/actions/runs/{run}", s.asInstall(s.getRun))
	s.mux.HandleFunc("GET /repos/{owner}/{name}/actions/runs/{run}/jobs", s.asInstall(s.listJobs))
	return s
}

// Do changes the state while no request is answered.
func (s *Server) Do(change func()) {
	s.mu.Lock()
	defer s.mu.Unlock()
	change()
}

// Install adds an installation with a limit of 5,000 requests an hour.
func (s *Server) Install(id int64, owner string, repos ...*Repo) *Install {
	in := &Install{ID: id, Owner: owner, Repos: repos, Limit: 5000, Reset: s.now().Add(time.Hour)}
	s.Do(func() { s.installs = append(s.installs, in) })
	return in
}

// Fail makes requests whose path has part answer code, with these header
// lines ("Name: value"); code 0 ends it.
func (s *Server) Fail(part string, code int, header ...string) {
	s.Do(func() {
		s.header = http.Header{}
		for _, line := range header {
			name, value, _ := strings.Cut(line, ": ")
			s.header.Set(name, value)
		}
		s.fail = func(path string) int {
			if strings.Contains(path, part) {
				return code
			}
			return 0
		}
	})
}

// Fill adds bytes to every run and job, to give answers GitHub's size.
func (s *Server) Fill(bytes int) { s.Do(func() { s.filler = strings.Repeat("x", bytes) }) }

// Requests returns the requests since the last call.
func (s *Server) Requests() []Request {
	s.mu.Lock()
	defer s.mu.Unlock()
	log := s.log
	s.log = nil
	return log
}

// ServeHTTP answers one request at a time.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := &recorder{ResponseWriter: w, code: http.StatusOK}
	if code := s.fail(r.URL.Path); code != 0 {
		for k, v := range s.header {
			w.Header()[k] = v
		}
		http.Error(rec, `{"message": "made to fail"}`, code)
	} else {
		s.mux.ServeHTTP(rec, r)
	}
	s.log = append(s.log, Request{Path: r.URL.RequestURI(), Code: rec.code})
}

type recorder struct {
	http.ResponseWriter
	code int
}

func (r *recorder) WriteHeader(code int) {
	r.code = code
	r.ResponseWriter.WriteHeader(code)
}

func (s *Server) find(id string) *Install {
	for _, in := range s.installs {
		if fmt.Sprint(in.ID) == id && !in.Removed {
			return in
		}
	}
	return nil
}
