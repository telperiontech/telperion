// Package contract runs the real actions/runner-route against the server's
// status answers. The status JSON is the only thing the two share, so this is
// where a change on either side that breaks the other shows up.
package contract

import (
	"cmp"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"maps"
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
	"github.com/telperiontech/telperion/apps/switchyard/internal/decisions"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

const token = "the-laptop-token"

// yard is a server with one machine, "laptop", whose clock the test sets.
type yard struct {
	now       time.Time
	agents    *httptest.Server
	internal  *httptest.Server
	decisions *decisions.Log
}

func newYard(t *testing.T) *yard {
	y := &yard{now: time.Now(), decisions: &decisions.Log{}}
	places := match.New([]match.Machine{{Name: "laptop", Labels: []string{"self-hosted", "laptop-box"}}})
	reg := machines.New(machines.Options{Names: []string{"laptop"}, Owns: places.Owns, Now: func() time.Time { return y.now }})
	y.agents = httptest.NewServer(api.NewAgents(api.AgentOptions{
		Registry: reg, Log: slog.New(slog.DiscardHandler),
		ByToken: func(got string) (string, bool) { return "laptop", got == token },
	}))
	y.internal = httptest.NewServer(api.NewInternal(api.InternalOptions{Registry: reg, Decisions: y.decisions, Version: "test"}))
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

type decision struct {
	target, group, runner, decision, log string
	failed                               bool
}

// current is the action in this repo. Released versions, whose repos may not
// have moved on yet, are in directories below oldActions, by their version.
const current = "../../../../actions/runner-route"

var oldActions = os.Getenv("OLD_RUNNER_ROUTES")

// job is what one run of the action is asked.
type job struct {
	action   string // default: current
	whenBusy string
	needs    string
	extra    map[string]any // more keys of the config
}

// route runs the action's script with a config as the README of runner-route
// shows it for autoscaled runners.
func (y *yard) route(t *testing.T, j job) decision {
	t.Helper()
	dir := t.TempDir()
	config, output := filepath.Join(dir, "config.json"), filepath.Join(dir, "output")
	values := map[string]any{
		"fallback": "ubuntu-latest", "when_busy": j.whenBusy,
		"targets": map[string]any{"laptop": map[string]any{
			"labels": []string{"self-hosted", "laptop-box"},
			"status": map[string]any{
				"url": y.internal.URL + "/status/laptop.json", "max_age": 60,
				"accept": `.power == "ac"`, "free": ".capacity - .busy",
			},
		}},
		"profiles": map[string]any{"default": []string{"laptop"}},
	}
	maps.Copy(values, j.extra)
	b, _ := json.Marshal(values)
	if err := os.WriteFile(config, b, 0o600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("bash", filepath.Join(cmp.Or(j.action, current), "src/route.sh"))
	cmd.Env = append(os.Environ(),
		"GITHUB_ACTIONS=", "GITHUB_STEP_SUMMARY=", "GITHUB_OUTPUT="+output, "GITHUB_API_URL="+github(t),
		"GITHUB_REPOSITORY_OWNER=acme", "GITHUB_REPOSITORY=acme/app",
		"GITHUB_RUN_ID=77",
		"INPUT_CONFIG="+config, "INPUT_TOKEN=not-a-real-token", "INPUT_NEEDS="+j.needs)
	log, err := cmd.CombinedOutput()
	if err != nil {
		return decision{failed: true, log: string(log)}
	}
	out, err := os.ReadFile(output)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for line := range strings.Lines(string(out)) {
		k, v, _ := strings.Cut(strings.TrimSpace(line), "=")
		got[k] = v
	}
	return decision{target: got["target"], group: got["group"], runner: got["runner"], decision: got["decision"], log: string(log)}
}

func skipOnWindows(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the action runs on Linux; the Docker test target runs this")
	}
}

// laptop's groups as its agent reports them, with room for so many Android jobs.
func groups(androidBusy int, ready bool) []machines.Group {
	serves := []machines.Served{{Scope: "acme", Ready: ready}}
	return []machines.Group{
		{Name: "linux", Label: "laptop-box", Offers: []string{"linux", "arm64"}, Busy: 1, Serves: serves},
		{Name: "android", Label: "laptop-box-android", Offers: []string{"linux", "arm64", "android"}, Busy: androidBusy, Limit: 2, Serves: serves},
		{Name: "stolen", Label: "desktop-box", Offers: []string{"linux", "arm64", "gpu"}, Serves: serves},
	}
}

// An agent of 0.2 reports no groups, one of 0.3 does; the answers for a plain
// job are the same, whatever version of the action asks.
func TestRunnerRoute(t *testing.T) {
	skipOnWindows(t)
	free := machines.Report{Power: machines.AC, Busy: 3, Capacity: 8}
	full := machines.Report{Power: machines.AC, Busy: 8, Capacity: 8}
	onBattery := machines.Report{Power: machines.Battery, Capacity: 8}
	silent := machines.Report{Power: machines.AC}

	actions := map[string]string{"current": current}
	for _, version := range []string{"1.2.0", "1.3.0"} {
		if oldActions != "" {
			actions[version] = filepath.Join(oldActions, version)
		}
	}
	for _, c := range []struct {
		name     string
		report   *machines.Report // nil: it never reported
		age      time.Duration
		whenBusy string
		want     string // target/decision
		log      string // of the current action
	}{
		{name: "free", report: &free, whenBusy: "fallback", want: "laptop/idle", log: ": chosen"},
		{name: "full", report: &full, whenBusy: "fallback", want: "fallback/fallback", log: "no free capacity (free 0 of 8)"},
		{name: "full, queueing", report: &full, whenBusy: "queue", want: "laptop/queue", log: "(capacity 8)"},
		{name: "on battery", report: &onBattery, whenBusy: "fallback", want: "fallback/fallback", log: "does not pass the accept rule"},
		{name: "power unknown", report: &machines.Report{Power: machines.Unknown, Capacity: 8}, whenBusy: "fallback", want: "fallback/fallback", log: "does not pass the accept rule"},
		{name: "no autoscaler", report: &silent, whenBusy: "queue", want: "fallback/fallback", log: "no free capacity (free 0 of 0)"},
		{name: "stale", report: &free, age: 5 * time.Minute, whenBusy: "queue", want: "fallback/fallback", log: "s old (max_age 60)"},
		{name: "never reported", whenBusy: "queue", want: "fallback/fallback", log: "answered HTTP 404"},
	} {
		for version, action := range actions {
			for agent, offers := range map[string][]machines.Group{"old agent": nil, "new agent": groups(0, true)} {
				t.Run(c.name+"/"+agent+"/"+version, func(t *testing.T) {
					t.Parallel()
					y := newYard(t)
					if c.report != nil {
						rep := *c.report
						rep.Groups = offers
						y.report(t, c.age, rep)
					}
					got := y.route(t, job{action: action, whenBusy: c.whenBusy})
					if got.failed || got.target+"/"+got.decision != c.want {
						t.Errorf("chose %s/%s, want %s:\n%s", got.target, got.decision, c.want, got.log)
					}
					if version == "current" && !strings.Contains(got.log, c.log) {
						t.Errorf("no %q in the log:\n%s", c.log, got.log)
					}
					wantRunner := map[string]string{"laptop": `["self-hosted","laptop-box"]`, "fallback": `"ubuntu-latest"`}[got.target]
					if got.runner != wantRunner {
						t.Errorf("runner = %s, want %s", got.runner, wantRunner)
					}
				})
			}
		}
	}
}

// What a job needs is matched with what the machine's agent said it offers.
func TestNeeds(t *testing.T) {
	skipOnWindows(t)
	hosted := map[string]any{"hosted": map[string]any{"linux": map[string]any{"runs_on": "ubuntu-latest", "offers": []string{"linux", "amd64"}, "usd_per_minute": 0.006}}}
	for _, c := range []struct {
		name  string
		rep   machines.Report
		age   time.Duration
		needs string
		want  string // target/group/decision, or what the failure says
		log   string
	}{
		{"free", machines.Report{Power: machines.AC, Busy: 1, Capacity: 8, Groups: groups(0, true)}, 0, "linux android", "laptop/android/idle", ""},
		{"the plain group first", machines.Report{Power: machines.AC, Busy: 1, Capacity: 8, Groups: groups(0, true)}, 0, "", "laptop/linux/idle", ""},
		{"its slots are busy", machines.Report{Power: machines.AC, Busy: 3, Capacity: 8, Groups: groups(2, true)}, 0, "android", "laptop/android/queue", "queued on laptop/android (capacity 2)"},
		{"not ready", machines.Report{Power: machines.AC, Busy: 1, Capacity: 8, Groups: groups(0, false)}, 0, "android", "laptop/android/queue", "not ready for acme"},
		{"off", machines.Report{Power: machines.AC, Busy: 1, Capacity: 8, Groups: groups(0, true)}, 10 * time.Hour, "android", "laptop/android/queue", "which is off"},
		{"the autoscaler is silent", machines.Report{Power: machines.AC, Groups: groups(0, false)}, 0, "android", "laptop/android/queue", "which is off"},
		{"a label of another machine", machines.Report{Power: machines.AC, Capacity: 8, Groups: groups(0, true)}, 0, "gpu", `nothing offers "gpu"`, ""},
		{"an old agent", machines.Report{Power: machines.AC, Capacity: 8}, 0, "android", `nothing offers "android"`, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			y := newYard(t)
			y.report(t, c.age, c.rep)
			extra := maps.Clone(hosted)
			extra["report_url"] = y.internal.URL + "/decisions"
			got := y.route(t, job{whenBusy: "queue", needs: c.needs, extra: extra})
			if got.failed {
				if !strings.Contains(got.log, c.want) {
					t.Errorf("failed without %q:\n%s", c.want, got.log)
				}
				return
			}
			if got.target+"/"+got.group+"/"+got.decision != c.want || !strings.Contains(got.log, c.log) {
				t.Errorf("chose %s/%s/%s, want %s and %q in the log:\n%s", got.target, got.group, got.decision, c.want, c.log, got.log)
			}
			var labels []string
			if err := json.Unmarshal([]byte(got.runner), &labels); err != nil {
				t.Fatal(err)
			}
			said, found := y.decisions.Find("acme/app", 77, labels)
			if !found || said.Decision != got.decision || said.Group != got.group || said.Reason == "" {
				t.Errorf("Switchyard heard %+v %v", said, found)
			}
		})
	}
}

// While Switchyard is down the file the agent keeps is the backup address.
func TestStatusFileAsBackup(t *testing.T) {
	skipOnWindows(t)
	dir := t.TempDir()
	rep := machines.Report{Power: machines.AC, Busy: 1, Capacity: 8, Groups: groups(0, true)[:2]}
	if err := agent.StatusFile(filepath.Join(dir, "status.json")).Write(time.Now(), rep); err != nil {
		t.Fatal(err)
	}
	files := httptest.NewServer(http.FileServer(http.Dir(dir)))
	defer files.Close()
	y := newYard(t) // never heard of the laptop: 404
	got := y.route(t, job{whenBusy: "queue", needs: "android", extra: map[string]any{"targets": map[string]any{"laptop": map[string]any{
		"labels": []string{"self-hosted", "laptop-box"},
		"status": map[string]any{"url": y.internal.URL + "/status/laptop.json", "backup_urls": []string{files.URL + "/status.json"}, "max_age": 60},
	}}}})
	if got.group != "android" || got.decision != "idle" || !strings.Contains(got.log, "read from backup 1") {
		t.Errorf("%+v", got)
	}
}
