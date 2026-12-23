// Package contract runs the real actions/runner-route against the server's
// status answers. The status JSON is the only thing the two share, so this is
// where a change on either side that breaks the other shows up.
package contract

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/agent"
	"github.com/telperiontech/telperion/apps/switchyard/internal/api"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

const token = "the-laptop-token"

// yard is a server with one machine, "laptop", whose clock the test sets.
type yard struct {
	now      time.Time
	agents   *httptest.Server
	internal *httptest.Server
}

func newYard(t *testing.T) *yard {
	y := &yard{now: time.Now()}
	reg := machines.New(machines.Options{Names: []string{"laptop"}, Now: func() time.Time { return y.now }})
	y.agents = httptest.NewServer(api.NewAgents(api.AgentOptions{
		Registry: reg, Log: slog.New(slog.DiscardHandler),
		ByToken: func(got string) (string, bool) { return "laptop", got == token },
	}))
	y.internal = httptest.NewServer(api.NewInternal(reg, nil, "test"))
	t.Cleanup(y.agents.Close)
	t.Cleanup(y.internal.Close)
	return y
}

// report sends one the way the agent does, received age ago.
func (y *yard) report(t *testing.T, age time.Duration, rep machines.Report) {
	t.Helper()
	y.now = time.Now().Add(-age)
	if err := (agent.Client{URL: y.agents.URL, Token: token, HTTP: agent.NewHTTPClient()}).Send(context.Background(), rep); err != nil {
		t.Fatal(err)
	}
	y.now = time.Now()
}

// github answers what the action asks GitHub for an organization whose runners
// are autoscaled: the runner list is empty.
func github(t *testing.T) string {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /users/acme", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, `{"login":"acme","type":"Organization"}`)
	})
	mux.HandleFunc("GET /orgs/acme/actions/runners", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, `{"total_count":0,"runners":[]}`)
	})
	s := httptest.NewServer(mux)
	t.Cleanup(s.Close)
	return s.URL
}

type decision struct{ target, runner, decision, log string }

// route runs the action's script with a config as the README of runner-route
// shows it for autoscaled runners.
func (y *yard) route(t *testing.T, whenBusy string) decision {
	t.Helper()
	dir := t.TempDir()
	config, output := filepath.Join(dir, "config.json"), filepath.Join(dir, "output")
	b, _ := json.Marshal(map[string]any{
		"fallback": "ubuntu-latest", "when_busy": whenBusy,
		"targets": map[string]any{"laptop": map[string]any{
			"labels": []string{"self-hosted", "laptop-box"},
			"status": map[string]any{
				"url": y.internal.URL + "/status/laptop.json", "max_age": 60,
				"accept": `.power == "ac"`, "free": ".capacity - .busy",
			},
		}},
		"profiles": map[string]any{"default": []string{"laptop"}},
	})
	if err := os.WriteFile(config, b, 0o600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("bash", "../../../../actions/runner-route/src/route.sh")
	cmd.Env = append(os.Environ(),
		"GITHUB_ACTIONS=", "GITHUB_STEP_SUMMARY=", "GITHUB_OUTPUT="+output, "GITHUB_API_URL="+github(t),
		"GITHUB_REPOSITORY_OWNER=acme", "GITHUB_REPOSITORY=acme/app",
		"INPUT_CONFIG="+config, "INPUT_TOKEN=not-a-real-token")
	log, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("runner-route: %v\n%s", err, log)
	}
	out, err := os.ReadFile(output)
	if err != nil {
		t.Fatal(err)
	}
	values := map[string]string{}
	for line := range strings.Lines(string(out)) {
		k, v, _ := strings.Cut(strings.TrimSpace(line), "=")
		values[k] = v
	}
	return decision{target: values["target"], runner: values["runner"], decision: values["decision"], log: string(log)}
}

func TestRunnerRoute(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the action runs on Linux; the Docker test target runs this")
	}
	free := machines.Report{Power: machines.AC, Busy: 3, Capacity: 8}
	full := machines.Report{Power: machines.AC, Busy: 8, Capacity: 8}
	onBattery := machines.Report{Power: machines.Battery, Capacity: 8}

	for _, c := range []struct {
		name     string
		report   *machines.Report // nil: it never reported
		age      time.Duration
		whenBusy string
		want     string // target/decision
		log      string
	}{
		{"free", &free, 0, "fallback", "laptop/idle", "laptop: chosen"},
		{"full", &full, 0, "fallback", "fallback/fallback", "no free capacity (free 0 of 8)"},
		{"full, queueing", &full, 0, "queue", "laptop/queue", "queued on laptop (capacity 8)"},
		{"on battery", &onBattery, 0, "fallback", "fallback/fallback", "does not pass the accept rule"},
		{"power unknown", &machines.Report{Power: machines.Unknown, Capacity: 8}, 0, "fallback", "fallback/fallback", "does not pass the accept rule"},
		{"no autoscaler", &machines.Report{Power: machines.AC}, 0, "queue", "fallback/fallback", "no free capacity (free 0 of 0)"},
		{"stale", &free, 5 * time.Minute, "queue", "fallback/fallback", "s old (max_age 60)"},
		{"never reported", nil, 0, "queue", "fallback/fallback", "answered HTTP 404"},
	} {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			y := newYard(t)
			if c.report != nil {
				y.report(t, c.age, *c.report)
			}
			got := y.route(t, c.whenBusy)
			if got.target+"/"+got.decision != c.want || !strings.Contains(got.log, c.log) {
				t.Errorf("chose %s/%s, want %s and %q in the log:\n%s", got.target, got.decision, c.want, c.log, got.log)
			}
			wantRunner := map[string]string{"laptop": `["self-hosted","laptop-box"]`, "fallback": `"ubuntu-latest"`}[got.target]
			if got.runner != wantRunner {
				t.Errorf("runner = %s, want %s", got.runner, wantRunner)
			}
		})
	}
}
