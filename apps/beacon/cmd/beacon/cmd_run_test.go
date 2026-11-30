package main

import (
	"encoding/json"
	"flag"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
)

func TestParseArgs(t *testing.T) {
	fs := flag.NewFlagSet("t", flag.ContinueOnError)
	wait := fs.Bool("wait", false, "")
	bump := fs.String("bump", "", "")
	pos, err := parseArgs(fs, []string{"--wait", "release", "calm", "--bump", "minor"})
	if err != nil || !*wait || *bump != "minor" || !slices.Equal(pos, []string{"release", "calm"}) {
		t.Errorf("parseArgs = %v %v, wait %v, bump %q", pos, err, *wait, *bump)
	}
}

func TestRunRequest(t *testing.T) {
	s := func(v string) *string { return &v }
	f := runFlags{bump: s("patch"), version: s(""), target: s("prod"), deploy: s("prod, staging,")}
	for _, c := range []struct {
		args []string
		want plan.Request
		err  string
	}{
		{[]string{"release", "calm"}, plan.Request{Kind: "release", Package: "calm", Bump: "patch", Target: "prod", Deploy: map[string]bool{"prod": true, "staging": true}}, ""},
		{[]string{"recipe", "libs"}, plan.Request{Recipe: "libs"}, ""},
		{nil, plan.Request{}, "what to run"},
		{[]string{"recipe"}, plan.Request{}, "one argument"},
		{[]string{"publish", "calm"}, plan.Request{}, `cannot run "publish"`},
	} {
		got, err := f.request(c.args)
		if c.err != "" {
			if err == nil || !strings.Contains(err.Error(), c.err) {
				t.Errorf("%v: err %v, want %q", c.args, err, c.err)
			}
			continue
		}
		if err != nil || !reflect.DeepEqual(got, c.want) {
			t.Errorf("%v = %+v %v, want %+v", c.args, got, err, c.want)
		}
	}
}

func TestChanges(t *testing.T) {
	before := model.Run{ID: 7, State: model.RunRunning, Steps: []model.Step{{Key: "a", State: model.StepRunning}, {Key: "b", State: model.StepWaiting}}}
	if got := changes(model.Run{}, before); !strings.Contains(got, "a [running]") || !strings.Contains(got, "b [waiting]") {
		t.Errorf("first = %q", got)
	}
	now := before
	now.Steps = []model.Step{{Key: "a", State: model.StepDone}, {Key: "b", State: model.StepWaiting}}
	if got := changes(before, now); strings.Count(got, "\n") != 1 || !strings.Contains(got, "a [done]") {
		t.Errorf("a step changed = %q", got)
	}
	now.State = model.RunDone
	if got := changes(before, now); !strings.Contains(got, "run 7 done") {
		t.Errorf("the run ended = %q", got)
	}
}

// fakeAPI answers a preview (refused when refuse), a start and a run that
// ends in state.
func fakeAPI(t *testing.T, refuse bool, state model.RunState) (*[]string, func()) {
	var calls []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls = append(calls, r.Method+" "+r.URL.Path)
		switch r.Method + " " + r.URL.Path {
		case "POST /api/v1/preview":
			refusals := []string{}
			if refuse {
				refusals = []string{"this token may not release calm"}
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"title": "Release calm", "fingerprint": "fp1", "refusals": refusals})
		case "POST /api/v1/runs":
			var body struct {
				Recipe, Expect string
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body.Expect != "fp1" || body.Recipe != "libs" || r.Header.Get("Idempotency-Key") != "k1" {
				t.Errorf("start %+v key %q", body, r.Header.Get("Idempotency-Key"))
			}
			_, _ = w.Write([]byte(`{"run":7}`))
		case "GET /api/v1/runs/7":
			_ = json.NewEncoder(w).Encode(model.Run{ID: 7, State: state, Steps: []model.Step{{Key: "a", State: model.StepDone}}})
		default:
			http.NotFound(w, r)
		}
	}))
	t.Setenv("BEACON_URL", srv.URL)
	t.Setenv("BEACON_TOKEN", "secret")
	return &calls, srv.Close
}

// quiet runs f with stdout and stderr discarded, answering what f printed.
func quiet(t *testing.T, f func() int) (int, string) {
	t.Helper()
	r, w, _ := os.Pipe()
	stdout, stderr := os.Stdout, os.Stderr
	os.Stdout, os.Stderr = w, w
	code := f()
	os.Stdout, os.Stderr = stdout, stderr
	w.Close()
	b, _ := io.ReadAll(r)
	return code, string(b)
}

func TestRunCmd(t *testing.T) {
	for _, c := range []struct {
		name   string
		refuse bool
		state  model.RunState
		code   int
		calls  []string
	}{
		{"done", false, model.RunDone, 0, []string{"POST /api/v1/preview", "POST /api/v1/runs", "GET /api/v1/runs/7"}},
		{"failed", false, model.RunFailed, 3, []string{"POST /api/v1/preview", "POST /api/v1/runs", "GET /api/v1/runs/7"}},
		{"refused", true, model.RunDone, 1, []string{"POST /api/v1/preview"}},
	} {
		t.Run(c.name, func(t *testing.T) {
			calls, stop := fakeAPI(t, c.refuse, c.state)
			defer stop()
			code, out := quiet(t, func() int { return runCmd([]string{"recipe", "libs", "--wait", "--key", "k1"}) })
			if code != c.code || !slices.Equal(*calls, c.calls) {
				t.Errorf("exit %d, calls %v; want %d, %v\n%s", code, *calls, c.code, c.calls, out)
			}
			if !strings.Contains(out, "Release calm") || !strings.Contains(out, "fingerprint: fp1") {
				t.Errorf("the preview is not printed:\n%s", out)
			}
		})
	}
}
