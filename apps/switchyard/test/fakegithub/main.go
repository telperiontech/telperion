// Command fakegithub is a GitHub with REPOS made-up private repos (15) of the
// account "acme", for the memory check and for trying the server by hand: a
// month of runs, and new jobs all the time. It takes any App and private key.
//
//	SWITCHYARD_GITHUB_API=http://localhost:7900
//
// GET /requests counts what it was asked, by status code.
package main

import (
	"cmp"
	"encoding/json"
	"fmt"
	"log"
	"math/rand/v2"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github/githubtest"
)

const (
	runsADay  = 12
	jobsARun  = 3
	fillBytes = 12_000 // GitHub's runs have about 15 kB each
	jobTakes  = 40 * time.Second
	newRun    = 5 * time.Second
)

var labels = [][]string{{"self-hosted", "laptop-box"}, {"self-hosted", "desktop-box"}, {"ubuntu-latest"}, {"self-hosted", "router"}}

type world struct {
	hub   *githubtest.Server
	repos []*githubtest.Repo
	last  int64
}

func main() {
	n, err := strconv.Atoi(cmp.Or(os.Getenv("REPOS"), "15"))
	if err != nil {
		log.Fatal(err)
	}
	w := &world{hub: githubtest.New(time.Now), last: 1000}
	for i := range n {
		repo := &githubtest.Repo{ID: int64(i + 1), Name: fmt.Sprintf("acme/repo-%02d", i+1)}
		for at := time.Now().AddDate(0, 0, -30); at.Before(time.Now().Add(-time.Hour)); at = at.Add(24 * time.Hour / runsADay) {
			run := w.run(at)
			w.start(run, at)
			w.end(run, at.Add(5*time.Minute))
			repo.Runs = append(repo.Runs, run)
		}
		w.repos = append(w.repos, repo)
	}
	w.hub.Install(1, "acme", w.repos...)
	w.hub.Fill(fillBytes)
	go w.live()

	var mu sync.Mutex
	counts := map[int]int{}
	http.HandleFunc("GET /requests", func(rw http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		for _, r := range w.hub.Requests() {
			counts[r.Code]++
		}
		_ = json.NewEncoder(rw).Encode(counts)
	})
	http.Handle("/", w.hub)
	log.Println("listening on :7900")
	log.Fatal(http.ListenAndServe(":7900", nil)) //nolint:gosec // a test server
}

// live starts a run every newRun and lets it end after jobTakes.
func (w *world) live() {
	for range time.Tick(newRun) {
		repo := w.repos[rand.IntN(len(w.repos))]
		w.hub.Do(func() { repo.Runs = append(repo.Runs, w.run(time.Now())) })
		run := repo.Runs[len(repo.Runs)-1]
		time.AfterFunc(newRun, func() { w.hub.Do(func() { w.start(run, time.Now()) }) })
		time.AfterFunc(jobTakes, func() { w.hub.Do(func() { w.end(run, time.Now()) }) })
	}
}

func (w *world) run(at time.Time) *githubtest.Run {
	w.last++
	run := &githubtest.Run{ID: w.last, Status: "queued", Created: at}
	for range jobsARun {
		w.last++
		run.Jobs = append(run.Jobs, &githubtest.Job{ID: w.last, Name: "build", Labels: labels[rand.IntN(len(labels))], Status: "queued", Created: at})
	}
	return run
}

func (w *world) start(run *githubtest.Run, at time.Time) {
	run.Status, run.Updated = "in_progress", at
	for _, j := range run.Jobs {
		j.Status, j.Runner, j.Group, j.Started = "in_progress", fmt.Sprintf("runner-%08x", rand.Uint32()), "Default", at
		if len(j.Labels) == 1 {
			j.Group = "GitHub Actions"
		}
	}
}

func (w *world) end(run *githubtest.Run, at time.Time) {
	run.Status, run.Conclusion, run.Updated = "completed", "success", at
	for _, j := range run.Jobs {
		j.Status, j.Conclusion, j.Completed = "completed", "success", at
	}
}
