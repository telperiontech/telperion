package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/report"
)

// what is what to run: a one-click action, a recipe or an ad-hoc plan.
type what struct {
	Kind    string `json:"kind,omitempty" jsonschema:"an action on one package: release, deploy or rerun (with package)"`
	Package string `json:"package,omitempty" jsonschema:"the package of the action"`
	Bump    string `json:"bump,omitempty" jsonschema:"release: major, minor or patch"`
	Version string `json:"version,omitempty" jsonschema:"release: an exact version instead of a bump; deploy, rerun: the version (default the latest)"`
	Target  string `json:"target,omitempty" jsonschema:"deploy: the target"`
	// Deploy is a list here; the API takes a set.
	Deploy []string    `json:"deploy,omitempty" jsonschema:"release: the targets to deploy the released version on once it is published"`
	Recipe string      `json:"recipe,omitempty" jsonschema:"a recipe to run (instead of an action)"`
	Plan   *model.Plan `json:"plan,omitempty" jsonschema:"an ad-hoc plan of steps (instead of an action or recipe)"`
}

// request is the request to preview or start. It asks for the release
// notes: they are written when the step fires whether or not the preview
// shows them, so the person sees them before agreeing. Preview and start
// send the same request, so their fingerprints agree.
func (w what) request() plan.Request {
	r := plan.Request{
		Kind: model.StepType(w.Kind), Package: w.Package, Bump: w.Bump, Version: w.Version, Target: w.Target,
		Recipe: w.Recipe, Plan: w.Plan, Notes: true,
	}
	if len(w.Deploy) > 0 {
		r.Deploy = map[string]bool{}
		for _, t := range w.Deploy {
			r.Deploy[t] = true
		}
	}
	return r
}

type startInput struct {
	what
	Expect         string `json:"expect" jsonschema:"the fingerprint of the preview the person agreed to; the run starts only while the preview is still that one"`
	IdempotencyKey string `json:"idempotency_key,omitempty" jsonschema:"a key of your choosing: calling start again with it answers the run it started instead of starting another"`
}

type runRef struct {
	Run int64 `json:"run" jsonschema:"the run id"`
}

// followHint tells the model how to follow a run without a turn per change:
// the CLI in the background when the session has it, else long waits.
func followHint(id int64) string {
	return fmt.Sprintf("To follow it: if you can run shell commands in the background and the beacon CLI is installed "+
		"(with BEACON_URL and BEACON_TOKEN set), run `beacon run-status %d --wait` in the background and stop calling run; "+
		"it exits when the run ends (0 done, 3 failed, 4 cancelled; 1: it could not follow). "+
		"Otherwise call run {run: %d, wait: 50, until: \"end\"} until it has ended.", id, id)
}

func addPreview(s *sdk.Server, c client) {
	sdk.AddTool(s, readOnly(&sdk.Tool{
		Name: "preview",
		Description: "What an action, recipe or plan would do, step by step, without starting it: versions, targets, waits, errors, warnings, " +
			"what this token may not start, and the fingerprint to pass to start as expect.",
	}), handler(c, func(ctx context.Context, c client, in what) (answer, error) {
		var raw json.RawMessage
		if err := c.do(ctx, http.MethodPost, "/api/v1/preview", in.request(), &raw); err != nil {
			return answer{}, err
		}
		p, _ := report.PreviewOf(raw)
		var r struct {
			Refusals []string `json:"refusals"`
		}
		_ = json.Unmarshal(raw, &r)
		return answer{report.Preview(p, r.Refusals)}, nil
	}))
}

func addStart(s *sdk.Server, c client) {
	sdk.AddTool(s, &sdk.Tool{
		Name: "start",
		Description: "Starts an action, recipe or plan. Call preview first, show the person what it would do, and call start only after they agree, " +
			"with the preview's fingerprint as expect: if anything changed since, nothing starts and the new preview is answered. " +
			"The answer says how to follow the run.",
		Annotations: &sdk.ToolAnnotations{DestructiveHint: boolPtr(true)},
	}, handler(c, func(ctx context.Context, c client, in startInput) (answer, error) {
		body := struct {
			plan.Request
			Expect string `json:"expect,omitempty"`
		}{in.request(), in.Expect}
		var out struct {
			Run      int64           `json:"run"`
			Replayed bool            `json:"replayed"`
			Preview  json.RawMessage `json:"preview"`
		}
		if err := c.do(ctx, http.MethodPost, "/api/v1/runs", body, &out, "Idempotency-Key", in.IdempotencyKey); err != nil {
			return answer{}, err
		}
		t := fmt.Sprintf("Started run %d. %s", out.Run, followHint(out.Run))
		if out.Replayed {
			t = fmt.Sprintf("Run %d was started by an earlier call with this idempotency key; nothing new started.", out.Run)
		}
		return answer{t}, nil
	}))
}

func addCancel(s *sdk.Server, c client) {
	sdk.AddTool(s, &sdk.Tool{
		Name:        "cancel_run",
		Description: "Cancels a run: its steps that have not started will not. What it started (a CI run, a deployment) goes on.",
		Annotations: &sdk.ToolAnnotations{DestructiveHint: boolPtr(true)},
	}, handler(c, func(ctx context.Context, c client, in runRef) (answer, error) {
		err := c.do(ctx, http.MethodPost, fmt.Sprintf("/api/v1/runs/%d/cancel", in.Run), nil, nil)
		return answer{fmt.Sprintf("Run %d is cancelled.", in.Run)}, err
	}))
}

func addResume(s *sdk.Server, c client) {
	sdk.AddTool(s, &sdk.Tool{
		Name:        "resume_run",
		Description: "Resumes a failed or cancelled run: done steps stay done; failed, skipped and cancelled ones start over with the versions computed at the first attempt.",
		Annotations: &sdk.ToolAnnotations{DestructiveHint: boolPtr(false)},
	}, handler(c, func(ctx context.Context, c client, in runRef) (answer, error) {
		err := c.do(ctx, http.MethodPost, fmt.Sprintf("/api/v1/runs/%d/resume", in.Run), nil, nil)
		return answer{fmt.Sprintf("Run %d is resumed. %s", in.Run, followHint(in.Run))}, err
	}))
}
