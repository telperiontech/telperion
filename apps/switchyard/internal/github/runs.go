package github

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
)

// PageSize is the most items GitHub gives per page.
const PageSize = 100

// Run is a workflow run as GitHub lists it.
type Run struct {
	ID        int64     `json:"id"`
	Attempt   int       `json:"run_attempt"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Finished says whether the run is over, unless it is run again.
func (r Run) Finished() bool { return r.Status == string(jobs.Completed) }

// RunPage is one page of a list of runs, the newest first.
type RunPage struct {
	Total int   `json:"total_count"`
	Runs  []Run `json:"workflow_runs"`
}

// RunsPath is the list of a repo's runs. filter is status or created, or nil
// for all.
func RunsPath(repo string, filter url.Values, page int) string {
	q := url.Values{"per_page": {strconv.Itoa(PageSize)}}
	for k, v := range filter {
		q[k] = v
	}
	if page > 1 {
		q.Set("page", strconv.Itoa(page))
	}
	return "/repos/" + repo + "/actions/runs?" + q.Encode()
}

// Runs reads a page of runs.
func (a *Account) Runs(ctx context.Context, path string, conditional bool) (p RunPage, err error) {
	return p, a.get(ctx, path, conditional, &p)
}

// RunPath is one run.
func RunPath(repo string, id int64) string {
	return fmt.Sprintf("/repos/%s/actions/runs/%d", repo, id)
}

// Run reads one run.
func (a *Account) Run(ctx context.Context, path string, conditional bool) (r Run, err error) {
	return r, a.get(ctx, path, conditional, &r)
}
