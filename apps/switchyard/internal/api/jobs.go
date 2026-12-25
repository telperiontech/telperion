package api

import (
	"context"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/stats"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
	"github.com/telperiontech/telperion/apps/switchyard/internal/waits"
)

// JobView is a job as the UI shows it.
type JobView struct {
	ID         int64      `json:"id"`
	Repo       string     `json:"repo"`
	Workflow   string     `json:"workflow"`
	Name       string     `json:"name"`
	Branch     string     `json:"branch"`
	Labels     []string   `json:"labels"`
	Runner     string     `json:"runner,omitempty"`
	Place      string     `json:"place"` // match.Machines.Place
	Conclusion string     `json:"conclusion,omitempty"`
	Created    time.Time  `json:"created"`
	Started    *time.Time `json:"started,omitempty"`
	Completed  *time.Time `json:"completed,omitempty"`
	URL        string     `json:"url"`
	// Waits and Routed are only there while the job is queued.
	Waits  *waits.Reason `json:"waits,omitempty"`
	Routed *RoutedView   `json:"routed,omitempty"`
}

// RoutedView is what runner-route said of the decision that sent a job where it is.
type RoutedView struct {
	Needs  []string `json:"needs"`
	Reason string   `json:"reason"`
}

func jobView(p jobs.Placed) JobView {
	return JobView{
		ID: p.ID, Repo: p.Repo, Workflow: p.Workflow, Name: p.Name, Branch: p.Branch, Labels: append([]string{}, p.Labels...),
		Runner: p.Runner, Place: p.Place, Conclusion: p.Conclusion, Created: p.Created.UTC(),
		Started: optional(p.Started), Completed: optional(p.Completed), URL: p.URL,
	}
}

func jobViews(all []jobs.Placed) []JobView {
	views := make([]JobView, 0, len(all))
	for _, p := range all {
		views = append(views, jobView(p))
	}
	return views
}

func optional(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	t = t.UTC()
	return &t
}

// SourceView is how reading one GitHub account goes (jobs.Source).
type SourceView struct {
	Owner   string        `json:"owner"`
	Repos   int           `json:"repos"`
	Read    *time.Time    `json:"read,omitempty"`
	Problem string        `json:"problem,omitempty"`
	Failing []FailingView `json:"failing"`
	History *time.Time    `json:"history,omitempty"`
}

// FailingView is a repo that cannot be read.
type FailingView struct {
	Repo    string `json:"repo"`
	Problem string `json:"problem"`
}

// JobsNow are the unfinished jobs and where they come from.
type JobsNow struct {
	GitHub  []SourceView `json:"github"`
	Running []JobView    `json:"running"` // the longest first
	Queued  []JobView    `json:"queued"`  // the longest wait first
	// Finished grows with every job that ends: the history has more.
	Finished int `json:"finished"`
}

// queued are the waiting jobs, with all that is known of why they wait.
func (o AdminOptions) queued(all []jobs.Placed, views []machines.View) []JobView {
	out := make([]JobView, 0, len(all))
	for _, p := range all {
		v := jobView(p)
		v.Waits = waits.Why(p, views)
		if d, found := o.Decisions.Find(p.Repo, p.RunID, p.Labels); found {
			v.Routed = &RoutedView{Needs: append([]string{}, d.Needs...), Reason: d.Reason}
		}
		out = append(out, v)
	}
	return out
}

func (o AdminOptions) jobsNow(views []machines.View) *JobsNow {
	if o.Jobs == nil {
		return nil
	}
	now := o.Jobs.Now()
	view := &JobsNow{GitHub: []SourceView{}, Queued: o.queued(now.Queued, views), Finished: now.Finished}
	// A router's jobs are short and say nothing about a machine's load.
	view.Running = jobViews(slices.DeleteFunc(now.Running, func(p jobs.Placed) bool { return o.Jobs.Machines().Router(p.Place) }))
	for _, s := range now.Sources {
		failing := []FailingView{}
		for _, f := range s.Failing {
			failing = append(failing, FailingView(f))
		}
		view.GitHub = append(view.GitHub, SourceView{
			Owner: s.Owner, Repos: s.Repos, Read: optional(s.Read), Problem: s.Problem, Failing: failing, History: optional(s.History),
		})
	}
	return view
}

// History reads finished jobs, and what the numbers are worked out from
// (internal/store).
type History interface {
	stats.History
	History(ctx context.Context, q store.HistoryQuery) (page []jobs.Job, total int, err error)
}

// jobPage is one page of the history, in the shape @telperion/ng-pack/pagination reads.
type jobPage struct {
	Items    []JobView `json:"items"`
	Total    int       `json:"total"`
	Page     int       `json:"page"`
	PageSize int       `json:"pageSize"`
}

// results are the values of ?result= and the conclusions they stand for.
var results = map[string][]string{
	"":          nil,
	"success":   {"success"},
	"failure":   {jobs.Failure, jobs.TimedOut},
	"cancelled": {jobs.Cancelled},
	"skipped":   {jobs.Skipped},
}

const (
	defaultPageSize = 25
	maxPageSize     = 100
	maxPage         = 1_000_000
)

// history is GET /api/jobs?page&pageSize&repo&machine&result: finished jobs,
// the last one first. A router's jobs are only in it when asked for.
func (o AdminOptions) history(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	number := func(name string, fallback, most int) int {
		n, err := strconv.Atoi(q.Get(name))
		if err != nil || n < 1 {
			return fallback
		}
		return min(n, most)
	}
	page, size := number("page", 1, maxPage), number("pageSize", defaultPageSize, maxPageSize)
	conclusions, known := results[q.Get("result")]
	if !known {
		writeError(w, http.StatusBadRequest, "result: success, failure, cancelled or skipped")
		return
	}
	places, place := o.Jobs.Machines(), q.Get("machine")
	found, total, err := o.History.History(r.Context(), store.HistoryQuery{
		Repo: q.Get("repo"), Conclusions: conclusions, Limit: size, Offset: (page - 1) * size,
		Place: func(j match.Job) bool {
			at := places.Place(j)
			return at == place || place == "" && !places.Router(at)
		},
	})
	if err != nil {
		o.failed(w, "history not read", err)
		return
	}
	out := jobPage{Items: []JobView{}, Total: total, Page: page, PageSize: size}
	for _, j := range found {
		out.Items = append(out.Items, jobView(jobs.Placed{Job: j, Place: places.Place(j.Matching())}))
	}
	writeJSON(w, http.StatusOK, out)
}

// filters is GET /api/jobs/filters: what the history can be filtered by.
func (o AdminOptions) filters(w http.ResponseWriter, r *http.Request) {
	repos, err := o.History.Repos(r.Context())
	if err != nil {
		o.failed(w, "repos not read", err)
		return
	}
	names := []string{}
	for _, repo := range repos {
		names = append(names, repo.Name)
	}
	writeJSON(w, http.StatusOK, map[string][]string{"repos": names, "machines": o.Jobs.Machines().Places()})
}

func (o AdminOptions) failed(w http.ResponseWriter, what string, err error) {
	o.Log.Error(what, "err", err)
	writeError(w, http.StatusInternalServerError, what)
}
