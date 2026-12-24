package mcp

import (
	"context"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestNoToken(t *testing.T) {
	f := newFixture(t)
	resp, err := http.Post(f.url, "application/json", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/list"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized || resp.Header.Get("WWW-Authenticate") == "" {
		t.Errorf("no token = %d %v", resp.StatusCode, resp.Header)
	}
}

func TestToolsByScope(t *testing.T) {
	f := newFixture(t)
	names := func(scopes ...access.Scope) []string {
		res, err := f.connect(t, fmt.Sprint("t", len(scopes)), scopes...).ListTools(context.Background(), nil)
		if err != nil {
			t.Fatal(err)
		}
		var out []string
		for _, tl := range res.Tools {
			out = append(out, tl.Name)
		}
		return out
	}
	if got := names(access.Read); !slices.Equal(got, []string{"changelog", "overview", "package", "recipes", "run", "runs"}) {
		t.Errorf("read tools = %v", got)
	}
	if got := names(access.Start, access.Control); !slices.Equal(got, []string{"cancel_run", "preview", "resume_run", "start"}) {
		t.Errorf("start and control tools = %v", got)
	}
}

func TestReadTools(t *testing.T) {
	f := newFixture(t)
	s := f.connect(t, "reader", access.Read)
	if text, isErr := call(t, s, "overview", nil); isErr || !strings.Contains(text, "- calm | 2.0.0: tagged ok") {
		t.Errorf("overview = %q", text)
	}
	if text, isErr := call(t, s, "package", map[string]any{"name": "calm"}); isErr || !strings.Contains(text, "Versions, newest first:\n- 2.0.0") {
		t.Errorf("package = %q", text)
	}
	if text, isErr := call(t, s, "package", map[string]any{"name": "nope"}); !isErr || !strings.Contains(text, "Beacon answered not_found") {
		t.Errorf("unknown package = %q (error %t)", text, isErr)
	}
	// a tool beyond the token's scopes is not there
	if _, err := s.CallTool(context.Background(), &sdk.CallToolParams{Name: "start"}); err == nil {
		t.Error("a reader may call start")
	}
}

func TestPreviewAndStart(t *testing.T) {
	f := newFixture(t)
	s := f.connect(t, "starter", access.Read, access.Start)
	release := map[string]any{"kind": "release", "package": "calm", "version": "2.0.0"}

	text, isErr := call(t, s, "preview", release)
	fp := regexp.MustCompile(`fingerprint: (\S+)`).FindStringSubmatch(text)
	if isErr || fp == nil {
		t.Fatalf("preview = %q", text)
	}

	stale := map[string]any{"kind": "release", "package": "calm", "version": "2.0.0", "expect": "stale"}
	if text, isErr := call(t, s, "start", stale); !isErr || !strings.Contains(text, "The current preview:") {
		t.Errorf("start with a stale expect = %q (error %t)", text, isErr)
	}

	start := map[string]any{"kind": "release", "package": "calm", "version": "2.0.0", "expect": fp[1], "idempotency_key": "k1"}
	text, isErr = call(t, s, "start", start)
	id := regexp.MustCompile(`Started run (\d+)`).FindStringSubmatch(text)
	if isErr || id == nil {
		t.Fatalf("start = %q", text)
	}
	if text, _ := call(t, s, "start", start); !strings.Contains(text, "Run "+id[1]+" was started by an earlier call") {
		t.Errorf("start again with the key = %q", text)
	}
	runs, _ := f.st.ListRuns(context.Background(), 0, 10)
	if len(runs) != 1 || runs[0].Source != "mcp" || runs[0].Actor != "token:starter" {
		t.Errorf("runs = %+v", runs)
	}
	if text, _ := call(t, s, "run", map[string]any{"run": runs[0].ID}); !strings.Contains(text, "release calm") || !strings.Contains(text, "via mcp") {
		t.Errorf("run = %q", text)
	}
}

func TestRunUntilEnd(t *testing.T) {
	f := newFixture(t)
	id, err := f.st.CreateRun(context.Background(), model.Run{
		Title: "release calm", State: model.RunRunning, Source: "ui", Actor: "admin",
		Steps: []model.Step{
			{Key: "first", Type: model.StepRelease, Package: "calm", State: model.StepDone},
			{Key: "second", Type: model.StepDeploy, Package: "calm", State: model.StepRunning},
			{Key: "third", Type: model.StepDeploy, Package: "calm", State: model.StepWaiting},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	s := f.connect(t, "reader", access.Read)
	text, isErr := call(t, s, "run", map[string]any{"run": id, "wait": 1, "until": "end"})
	if isErr || !strings.Contains(text, "1 of 3 steps done\n- second [running]") || strings.Contains(text, "third") ||
		!strings.Contains(text, fmt.Sprintf("beacon run-status %d --wait", id)) {
		t.Errorf("a wait that is over = %q (error %t)", text, isErr)
	}
	if text, isErr := call(t, s, "run", map[string]any{"run": id, "until": "later"}); !isErr || !strings.Contains(text, "bad_request") {
		t.Errorf("until later = %q (error %t)", text, isErr)
	}
}

func TestDeployStepLog(t *testing.T) {
	f := newFixture(t)
	id, err := f.st.CreateRun(context.Background(), model.Run{
		Title: "deploy calm", State: model.RunFailed, Source: "ui", Actor: "admin",
		Steps: []model.Step{{Key: "go", Type: model.StepDeploy, Package: "calm", Version: "2.0.0", Target: "main", DeployID: "d1", State: model.StepFailed}},
	})
	if err != nil {
		t.Fatal(err)
	}
	s := f.connect(t, "logs", access.Logs, access.Read)
	text, isErr := call(t, s, "step_log", map[string]any{"run": id, "step": "go"})
	if isErr || !strings.HasPrefix(text, "the deployment ended: failed") || !strings.Contains(text, "$ docker pull\npull access denied\n") || strings.Contains(text, "debug noise") {
		t.Errorf("deploy log = %q", text)
	}
	if text, isErr := call(t, s, "step_log", map[string]any{"run": id, "step": "nope"}); !isErr || !strings.Contains(text, "has no step nope") {
		t.Errorf("unknown step = %q", text)
	}
}
