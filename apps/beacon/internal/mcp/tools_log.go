package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/api"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

type stepLogInput struct {
	Run   int64  `json:"run" jsonschema:"the run id"`
	Step  string `json:"step" jsonschema:"the step key, as the run tool lists it"`
	Job   string `json:"job,omitempty" jsonschema:"release and rerun steps: the CI job, by name or id (default the last failed job, else the last one)"`
	Bytes int    `json:"bytes,omitempty" jsonschema:"how much of the log's end to read (default 32768, at most 262144)"`
}

const (
	defaultLogBytes = 32 << 10
	maxLogBytes     = 256 << 10
)

// ansi matches terminal escape sequences (colours, cursor moves).
var ansi = regexp.MustCompile(`\x1b\[[0-9;?]*[ -/]*[@-~]`)

func addStepLog(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name: "step_log",
		Description: "The end of a run step's log: a release or rerun step's CI job log, or a deploy step's deployment log. " +
			"Read it when a step failed, to tell why.",
	}), handler(c, func(ctx context.Context, c client, in stepLogInput) (answer, error) {
		size := in.Bytes
		if size <= 0 {
			size = defaultLogBytes
		}
		size = min(size, maxLogBytes)
		var run model.Run
		if err := c.do(ctx, http.MethodGet, fmt.Sprintf("/api/v1/runs/%d", in.Run), nil, &run); err != nil {
			return answer{}, err
		}
		st := run.Step(in.Step)
		switch {
		case st == nil:
			return answer{}, &remote.Error{Status: http.StatusNotFound, Message: "run " + fmt.Sprint(in.Run) + " has no step " + in.Step, Code: "not_found"}
		case st.Type == model.StepDeploy:
			return deployLog(ctx, c, in, size)
		}
		return jobLog(ctx, c, in, size)
	}))
}

func stepPath(in stepLogInput) string {
	return fmt.Sprintf("/api/v1/runs/%d/steps/%s/logs", in.Run, url.PathEscape(in.Step))
}

func jobLog(ctx context.Context, c client, in stepLogInput, size int) (answer, error) {
	var tl map[string]store.StepHistory
	if err := c.do(ctx, http.MethodGet, fmt.Sprintf("/api/v1/runs/%d/timeline", in.Run), nil, &tl); err != nil {
		return answer{}, err
	}
	jobs := tl[in.Step].Jobs
	job, ok := pickJob(jobs, in.Job)
	if !ok {
		names := make([]string, len(jobs))
		for i, j := range jobs {
			names[i] = j.Name
		}
		msg := "the step has no CI jobs (yet)"
		if in.Job != "" {
			msg = fmt.Sprintf("no job %q; its jobs: %s", in.Job, strings.Join(names, ", "))
		}
		return answer{}, &remote.Error{Status: http.StatusNotFound, Message: msg, Code: "not_found"}
	}
	var tail api.JobLogTail
	path := fmt.Sprintf("%s/jobs/%s?tail=%d", stepPath(in), url.PathEscape(job.ID), size)
	if err := c.do(ctx, http.MethodGet, path, nil, &tail); err != nil {
		return answer{}, err
	}
	head := fmt.Sprintf("CI job %q (%s %s)", job.Name, job.Status, job.Conclusion)
	if job.URL != "" {
		head += " " + job.URL
	}
	if tail.Start > 0 {
		head += fmt.Sprintf("\nthe last %d of %d bytes:", tail.Size-tail.Start, tail.Size)
	}
	return answer{head + "\n\n" + ansi.ReplaceAllString(tail.Text, "")}, nil
}

// pickJob finds a job by name or id; without one, the last failed job, else
// the last one.
func pickJob(jobs []model.Job, want string) (model.Job, bool) {
	if want != "" {
		i := slices.IndexFunc(jobs, func(j model.Job) bool { return j.ID == want || j.Name == want })
		if i < 0 {
			return model.Job{}, false
		}
		return jobs[i], true
	}
	for _, j := range slices.Backward(jobs) {
		if j.State() == model.Failed {
			return j, true
		}
	}
	if len(jobs) == 0 {
		return model.Job{}, false
	}
	return jobs[len(jobs)-1], true
}

func deployLog(ctx context.Context, c client, in stepLogInput, size int) (answer, error) {
	msgs, err := c.stream(ctx, stepPath(in)+"/deploy")
	if err != nil {
		return answer{}, err
	}
	var b strings.Builder
	status := "the deployment is still running"
	for _, raw := range msgs {
		var m api.DeployLogMessage
		if json.Unmarshal(raw, &m) != nil {
			continue
		}
		switch m.Type {
		case "entries":
			for _, e := range m.Entries {
				if e.Hidden {
					continue
				}
				if e.Command != "" {
					b.WriteString("$ " + e.Command + "\n")
				}
				b.WriteString(e.Output)
				if !strings.HasSuffix(e.Output, "\n") {
					b.WriteString("\n")
				}
			}
		case "end":
			status = "the deployment ended: " + m.Status
		case "error", "problem":
			status = m.Message
		}
	}
	log := ansi.ReplaceAllString(b.String(), "")
	if len(log) > size {
		log = log[len(log)-size:]
		if i := strings.IndexByte(log, '\n'); i >= 0 {
			log = log[i+1:]
		}
		status += fmt.Sprintf("; the last %d bytes", len(log))
	}
	return answer{status + "\n\n" + log}, nil
}
