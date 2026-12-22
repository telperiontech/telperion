package githubactions

import (
	"context"
	"errors"
	"net/url"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

type job struct {
	ID          int64     `json:"id"`
	RunAttempt  int       `json:"run_attempt"`
	Name        string    `json:"name"`
	Status      string    `json:"status"`
	Conclusion  string    `json:"conclusion"`
	StartedAt   time.Time `json:"started_at"`
	CompletedAt time.Time `json:"completed_at"`
	HTMLURL     string    `json:"html_url"`
	Steps       []struct {
		Number      int       `json:"number"`
		Name        string    `json:"name"`
		Status      string    `json:"status"`
		Conclusion  string    `json:"conclusion"`
		StartedAt   time.Time `json:"started_at"`
		CompletedAt time.Time `json:"completed_at"`
	} `json:"steps"`
}

type jobPage struct {
	Jobs []job `json:"jobs"`
}

// Jobs lists the jobs of the latest attempt of a run, with their steps, in
// one conditional request (httpclient.ErrNotModified when nothing changed). A
// workflow has at most 100 jobs per page; more are not reported.
func (c CI) Jobs(ctx context.Context, pkg catalog.Package, run string) ([]model.Job, error) {
	if pkg.CI == nil || pkg.CI.GitHubActions == nil {
		return nil, errors.New("the package's CI is not GitHub Actions")
	}
	if _, err := strconv.ParseInt(run, 10, 64); err != nil {
		return nil, errors.New("not a GitHub Actions run id: " + run)
	}
	path := "/actions/runs/" + url.PathEscape(run) + "/jobs?per_page=100"
	var page jobPage
	if err := c.API.Do(ctx, githubapi.Call{Repo: pkg.Repo.GitHub, Path: path, ETagKey: pkg.Name + " " + path}, &page); err != nil {
		return nil, err
	}
	out := make([]model.Job, 0, len(page.Jobs))
	for _, j := range page.Jobs {
		mj := model.Job{
			ID: strconv.FormatInt(j.ID, 10), Run: run, Attempt: j.RunAttempt, Name: j.Name,
			Status: j.Status, Conclusion: j.Conclusion, Started: j.StartedAt, Completed: j.CompletedAt,
			URL: j.HTMLURL, Steps: make([]model.JobStep, 0, len(j.Steps)),
		}
		for _, s := range j.Steps {
			mj.Steps = append(mj.Steps, model.JobStep{
				Number: s.Number, Name: s.Name, Status: s.Status, Conclusion: s.Conclusion,
				Started: s.StartedAt, Completed: s.CompletedAt,
			})
		}
		out = append(out, mj)
	}
	return out, nil
}
