package api

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/decisions"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

const (
	token    = "token-of-the-laptop"
	password = "correct horse battery"
)

type fixture struct {
	reg                     *machines.Registry
	agents, admin, internal http.Handler
}

func newFixture() fixture {
	log := slog.New(slog.DiscardHandler)
	reg := machines.New(machines.Options{Names: []string{"laptop", "desktop"},
		Owns: func(machine, label string) bool { return strings.HasPrefix(label, machine) }})
	said := &decisions.Log{}
	return fixture{
		reg: reg,
		agents: NewAgents(AgentOptions{Registry: reg, Log: log, ByToken: func(t string) (string, bool) {
			return "laptop", t == token
		}}),
		admin: NewAdmin(AdminOptions{
			Registry: reg, Decisions: said, Log: log, Version: "1.2.3",
			UI:   http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, "ui") }),
			Auth: &session.Auth{Password: password, Key: []byte("key"), Cookie: "s", AllowBasic: true, Sleep: func(time.Duration) {}},
		}),
		internal: NewInternal(InternalOptions{Registry: reg, Decisions: said, Version: "1.2.3"}),
	}
}

func call(h http.Handler, method, path, body string, set ...func(*http.Request)) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	for _, f := range set {
		f(r)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func bearer(t string) func(*http.Request) {
	return func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+t) }
}

func admin(r *http.Request) { r.SetBasicAuth("admin", password) }

func TestReport(t *testing.T) {
	f := newFixture()
	report := func(body, tok string) int {
		return call(f.agents, http.MethodPost, "/agent/v1/report", body, bearer(tok)).Code
	}
	if got := call(f.internal, http.MethodGet, "/status/laptop.json", "").Code; got != http.StatusNotFound {
		t.Errorf("status before a report = %d", got)
	}
	before := time.Now().Unix()
	if got := report(`{"power":"ac","busy":3,"capacity":8,"version":"0.1.0","new_field":1}`, token); got != http.StatusNoContent {
		t.Fatalf("report = %d", got)
	}
	w := call(f.internal, http.MethodGet, "/status/laptop.json", "")
	var got map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || w.Code != http.StatusOK {
		t.Fatalf("status = %d %s", w.Code, w.Body)
	}
	if len(got) != 4 || got["power"] != "ac" || got["busy"] != 3.0 || got["capacity"] != 8.0 || got["time"].(float64) < float64(before) {
		t.Errorf("status = %v", got)
	}
	for body, want := range map[string]int{`{"power":"solar"}`: 400, `nope`: 400, `{"version":"` + strings.Repeat("x", 5000) + `"}`: 400} {
		if got := report(body, token); got != want {
			t.Errorf("report %.30s = %d, want %d", body, got, want)
		}
	}
	for _, path := range []string{"/status/desktop.json", "/status/laptop", "/status/nobody.json"} {
		if got := call(f.internal, http.MethodGet, path, "").Code; got != http.StatusNotFound {
			t.Errorf("%s = %d, want 404", path, got)
		}
	}
}

func TestUnknownToken(t *testing.T) {
	t.Parallel() // waits a second
	f := newFixture()
	if got := call(f.agents, http.MethodPost, "/agent/v1/report", `{"power":"ac"}`, bearer("wrong")); got.Code != http.StatusUnauthorized {
		t.Errorf("report = %d", got.Code)
	}
	if _, ok := f.reg.Status("laptop"); ok {
		t.Error("a report with a wrong token was taken")
	}
}

func TestReportRateLimit(t *testing.T) {
	f := newFixture()
	var w *httptest.ResponseRecorder
	for range 11 {
		w = call(f.agents, http.MethodPost, "/agent/v1/report", `{"power":"ac"}`, bearer(token))
	}
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Retry-After") == "" {
		t.Errorf("the 11th report at once = %d, Retry-After %q", w.Code, w.Header().Get("Retry-After"))
	}
}

// Each listener serves its own paths only: the internal ones have no login.
func TestListenersAreSeparate(t *testing.T) {
	f := newFixture()
	f.reg.Report("laptop", machines.Report{Power: machines.AC})
	for _, c := range []struct {
		h    http.Handler
		path string
	}{{f.agents, "/status/laptop.json"}, {f.agents, "/metrics"}, {f.agents, "/api/machines"}, {f.internal, "/api/machines"}, {f.internal, "/"}} {
		if got := call(c.h, http.MethodGet, c.path, "").Code; got != http.StatusNotFound {
			t.Errorf("%s = %d, want 404", c.path, got)
		}
	}
	if got := call(f.admin, http.MethodGet, "/status/laptop.json", "").Body.String(); got != "ui" {
		t.Errorf("the admin listener answers a status: %s", got)
	}
}

func TestLogin(t *testing.T) {
	f := newFixture()
	for _, path := range []string{"/api/machines", "/api/events", "/api/version", "/api/none"} {
		if got := call(f.admin, http.MethodGet, path, "").Code; got != http.StatusUnauthorized {
			t.Errorf("%s without a session = %d", path, got)
		}
	}
	if got := call(f.admin, http.MethodPost, "/api/login", `{"password":"wrong"}`).Code; got != http.StatusUnauthorized {
		t.Errorf("a wrong password = %d", got)
	}
	w := call(f.admin, http.MethodPost, "/api/login", `{"password":"`+password+`"}`)
	if w.Code != http.StatusNoContent || len(w.Result().Cookies()) != 1 {
		t.Fatalf("login = %d", w.Code)
	}
	withCookie := func(r *http.Request) { r.AddCookie(w.Result().Cookies()[0]) }
	if got := call(f.admin, http.MethodGet, "/api/machines", "", withCookie); got.Code != http.StatusOK || !strings.Contains(got.Body.String(), `"name":"laptop"`) {
		t.Errorf("machines = %d %s", got.Code, got.Body)
	}
	crossOrigin := func(r *http.Request) { r.Header.Set("Sec-Fetch-Site", "cross-site") }
	if got := call(f.admin, http.MethodPost, "/api/logout", "", withCookie, crossOrigin).Code; got != http.StatusForbidden {
		t.Errorf("a cross-origin post = %d", got)
	}
	if got := call(f.admin, http.MethodPost, "/", "").Code; got != http.StatusMethodNotAllowed {
		t.Errorf("POST / = %d", got)
	}
}

func TestStream(t *testing.T) {
	f := newFixture()
	s := httptest.NewServer(f.admin)
	defer s.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, s.URL+"/api/events", nil)
	admin(req)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	lines := bufio.NewScanner(resp.Body)
	next := func() Now {
		var now Now
		for lines.Scan() {
			if data, ok := strings.CutPrefix(lines.Text(), "data: "); ok {
				if err := json.Unmarshal([]byte(data), &now); err != nil {
					t.Fatal(err)
				}
				return now
			}
		}
		t.Fatalf("the stream ended: %v", lines.Err())
		return now
	}
	if now := next(); len(now.Machines) != 2 || now.Machines[0].Presence != machines.Waiting {
		t.Fatalf("first message = %+v", now)
	}
	f.reg.Report("laptop", machines.Report{Power: machines.Battery, Busy: 2, Capacity: 4})
	if m := next().Machines[0]; m.Presence != machines.Online || m.Power != machines.Battery || m.Busy != 2 {
		t.Errorf("after a report = %+v", m)
	}
}

func TestMetrics(t *testing.T) {
	now := time.Now()
	reg := machines.New(machines.Options{Names: []string{"laptop", "desktop"}, Now: func() time.Time { return now }})
	reg.Report("laptop", machines.Report{Power: machines.AC, Busy: 3, Capacity: 8})
	scrape := func() string {
		return call(NewInternal(InternalOptions{Registry: reg, Version: "1.2.3"}), http.MethodGet, "/metrics", "").Body.String()
	}
	body := scrape()
	for _, want := range []string{
		`switchyard_build_info{version="1.2.3"} 1`,
		`switchyard_machine_online{machine="laptop"} 1`,
		`switchyard_machine_busy{machine="laptop"} 3`,
		`switchyard_machine_capacity{machine="laptop"} 8`,
	} {
		if !strings.Contains(body, want+"\n") {
			t.Errorf("no %s in\n%s", want, body)
		}
	}
	if strings.Contains(body, "desktop") {
		t.Errorf("a machine nobody knows about yet has a sample:\n%s", body)
	}
	now = now.Add(2 * time.Minute)
	if body = scrape(); !strings.Contains(body, `online{machine="desktop"} 0`) || strings.Contains(body, "busy{") {
		t.Errorf("after two silent minutes:\n%s", body)
	}
}

func TestHealth(t *testing.T) {
	if got := call(newFixture().internal, http.MethodGet, "/healthz", "").Code; got != http.StatusOK {
		t.Errorf("healthz = %d", got)
	}
}

func TestGroupsInTheStatus(t *testing.T) {
	f := newFixture()
	group := func(label string) string {
		return `{"name":"` + label + `","label":"` + label + `","offers":["linux"],"busy":1,"limit":2,"serves":[{"scope":"acme","ready":true}],"new_field":1}`
	}
	send := func(groups string) int {
		return call(f.agents, http.MethodPost, "/agent/v1/report", `{"power":"ac","busy":1,"capacity":8,"groups":[`+groups+`]}`, bearer(token)).Code
	}
	if got := send(group("laptop-android") + "," + group("desktop-android")); got != http.StatusNoContent {
		t.Fatalf("report = %d", got)
	}
	got := call(f.internal, http.MethodGet, "/status/laptop.json", "").Body.String()
	const want = `"groups":[{"name":"laptop-android","labels":["self-hosted","laptop-android"],"offers":["linux"],"busy":1,"limit":2,"serves":[{"scope":"acme","ready":true}]}]}`
	if !strings.Contains(got, want) {
		t.Errorf("status = %s\nwant %s", got, want)
	}
	if got := send(`{"name":"x"}`); got != http.StatusBadRequest {
		t.Errorf("a broken group = %d", got)
	}
}

const decision = `{"repo":"acme/secret-plans","run_id":3,"run_attempt":1,"profile":"ci","needs":["linux","android"],"target":"laptop","group":"linux","runner":["self-hosted","laptop-box"],"decision":"queue","reason":"all busy","new_field":1}`

func TestDecisions(t *testing.T) {
	f := newFixture()
	post := func(h http.Handler, body string) *httptest.ResponseRecorder {
		return call(h, http.MethodPost, "/decisions", body)
	}
	for body, want := range map[string]int{
		decision: 204, `nope`: 400, `{}`: 400, strings.Replace(decision, "all busy", `\u001b[31m`, 1): 400,
		strings.Replace(decision, "all busy", strings.Repeat("x", 5000), 1): 400,
	} {
		if got := post(f.internal, body); got.Code != want {
			t.Errorf("%.60s = %d %s, want %d", body, got.Code, got.Body, want)
		}
	}
	if got := post(f.agents, decision).Code; got != http.StatusNotFound {
		t.Errorf("the agents listener takes a decision: %d", got)
	}
	if got := post(f.admin, decision).Code; got != http.StatusMethodNotAllowed {
		t.Errorf("the admin listener takes a decision: %d", got)
	}
	var last *httptest.ResponseRecorder
	for range 60 {
		last = post(f.internal, decision)
	}
	if last.Code != http.StatusTooManyRequests || last.Header().Get("Retry-After") == "" {
		t.Errorf("60 at once: %d", last.Code)
	}
}
