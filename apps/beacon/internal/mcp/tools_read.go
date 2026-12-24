package mcp

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/api"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/report"
)

type packageInput struct {
	Name string `json:"name" jsonschema:"the package name, as the overview lists it"`
}

type runsInput struct {
	Limit int `json:"limit,omitempty" jsonschema:"how many of the newest runs (default 10, at most 50)"`
}

type runInput struct {
	Run  int64 `json:"run" jsonschema:"the run id"`
	Wait int   `json:"wait,omitempty" jsonschema:"seconds to wait for the run to change or end before answering (at most 50); 0 answers at once"`
	// Until is ?until of the API.
	Until string `json:"until,omitempty" jsonschema:"what ends the wait: change (any change, the default) or end (only the end of the run)"`
}

func addOverview(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name:        "overview",
		Description: "All packages, one line each: the newest version's state per stage, gaps (stuck first) and unreleased commits.",
	}), handler(c, func(ctx context.Context, c client, _ none) (answer, error) {
		var o api.Overview
		err := c.do(ctx, http.MethodGet, "/api/v1/overview", nil, &o)
		return answer{report.Overview(o)}, err
	}))
}

func addPackage(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name:        "package",
		Description: "One package: its versions with their state per stage, unreleased commits, its recent runs and events.",
	}), handler(c, func(ctx context.Context, c client, in packageInput) (answer, error) {
		var d api.PackageDetail
		err := c.do(ctx, http.MethodGet, "/api/v1/packages/"+url.PathEscape(in.Name), nil, &d)
		return answer{report.Package(d)}, err
	}))
}

func addChangelog(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name:        "changelog",
		Description: "A package's changelog as Markdown, compiled from its releases.",
	}), handler(c, func(ctx context.Context, c client, in packageInput) (answer, error) {
		var md string
		err := c.do(ctx, http.MethodGet, "/api/v1/packages/"+url.PathEscape(in.Name)+"/changelog.md", nil, &md)
		return answer{md}, err
	}))
}

func addRecipes(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name:        "recipes",
		Description: "The recipes (named plans) with their steps; start one with preview and start {recipe}.",
	}), handler(c, func(ctx context.Context, c client, _ none) (answer, error) {
		var rs []model.Plan
		err := c.do(ctx, http.MethodGet, "/api/v1/recipes", nil, &rs)
		return answer{report.Recipes(rs)}, err
	}))
}

func addRuns(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name:        "runs",
		Description: "The newest runs (releases, deploys, recipes), one line each.",
	}), handler(c, func(ctx context.Context, c client, in runsInput) (answer, error) {
		limit := in.Limit
		if limit <= 0 {
			limit = 10
		}
		var rs []model.Run
		err := c.do(ctx, http.MethodGet, fmt.Sprintf("/api/v1/runs?limit=%d", min(limit, 50)), nil, &rs)
		return answer{report.Runs(rs)}, err
	}))
}

func addRun(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name: "run",
		Description: "A run with its steps and their state. With wait, it answers when the run changes or ends (or when the wait is over): " +
			"with until: end, only when it ends, and a run still going is answered in short. Prefer that to follow a run; " +
			"use until: change only when each step matters.",
	}), handler(c, func(ctx context.Context, c client, in runInput) (answer, error) {
		q := url.Values{}
		if in.Until != "" {
			q.Set("until", in.Until)
		}
		if wait := min(time.Duration(in.Wait)*time.Second, maxWait); wait > 0 {
			q.Set("wait", wait.String())
		}
		path := "/api/v1/runs/" + strconv.FormatInt(in.Run, 10) + "?" + q.Encode()
		var r model.Run
		if err := c.do(ctx, http.MethodGet, path, nil, &r); err != nil {
			return answer{}, err
		}
		if r.State != model.RunRunning {
			return answer{report.Run(r)}, nil
		}
		text := report.Run
		if in.Until == "end" {
			text = report.Progress
		}
		return answer{text(r) + "\nThe run is still running. " + followHint(r.ID) + "\n"}, nil
	}))
}
