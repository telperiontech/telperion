package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
)

// issue creates a token with the scopes and returns its secret.
func issue(t *testing.T, tokens token.Service, name string, scopes ...access.Scope) string {
	t.Helper()
	secret, _, err := tokens.Issue(context.Background(), name, access.Policy{Scopes: scopes}, nil)
	if err != nil {
		t.Fatal(err)
	}
	return secret
}

func bearerGet(t *testing.T, url, secret string) (int, []byte) {
	t.Helper()
	req, _ := http.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("Authorization", "Bearer "+secret)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, b
}

func TestAutomationReads(t *testing.T) {
	_, auto, st, _ := newServers(t)
	tokens := token.Service{Store: st}
	reader := issue(t, tokens, "reader", access.Read)
	logger := issue(t, tokens, "logger", access.Logs)
	id, err := st.CreateRun(context.Background(), model.Run{
		Title: "release calm", State: model.RunRunning, Source: "api", Actor: "token:reader",
		Steps: []model.Step{{Key: "calm", Type: model.StepRelease, Package: "calm", Version: "2.0.0", State: model.StepRunning}},
	})
	if err != nil {
		t.Fatal(err)
	}

	for _, path := range []string{
		"/api/v1/overview", "/api/v1/status", "/api/v1/packages/calm", "/api/v1/packages/calm/events",
		"/api/v1/packages/calm/changelog", "/api/v1/packages/calm/changelog.md", "/api/v1/recipes",
		"/api/v1/runs", fmt.Sprintf("/api/v1/runs/%d", id), fmt.Sprintf("/api/v1/runs/%d/timeline", id),
	} {
		if code, b := bearerGet(t, auto.URL+path, reader); code != http.StatusOK {
			t.Errorf("GET %s = %d %s", path, code, b)
		}
		if code, b := bearerGet(t, auto.URL+path, logger); code != http.StatusForbidden || !strings.Contains(string(b), `"code":"forbidden"`) {
			t.Errorf("GET %s without read = %d %s", path, code, b)
		}
	}

	code, b := bearerGet(t, auto.URL+"/api/v1/overview", reader)
	var o Overview
	if err := json.Unmarshal(b, &o); err != nil || code != http.StatusOK || len(o.Packages) != 2 {
		t.Errorf("overview = %d %s", code, b)
	}
	if code, b := bearerGet(t, auto.URL+"/api/v1/packages/nope", reader); code != http.StatusNotFound || !strings.Contains(string(b), `"code":"not_found"`) {
		t.Errorf("unknown package = %d %s", code, b)
	}

	logPath := fmt.Sprintf("/api/v1/runs/%d/steps/calm/logs/jobs/1", id)
	if code, _ := bearerGet(t, auto.URL+logPath, reader); code != http.StatusForbidden {
		t.Errorf("a log with read only = %d", code)
	}
	if code, b := bearerGet(t, auto.URL+logPath, logger); code == http.StatusForbidden || code == http.StatusUnauthorized {
		t.Errorf("a log with logs = %d %s", code, b)
	}

	if code, b := bearerGet(t, auto.URL+"/api/v1/whoami", logger); code != http.StatusOK || !strings.Contains(string(b), `"name":"logger"`) {
		t.Errorf("whoami = %d %s", code, b)
	}
}

func TestAutomationWait(t *testing.T) {
	_, auto, st, broker := newServers(t)
	reader := issue(t, token.Service{Store: st}, "reader", access.Read)
	ctx := context.Background()
	id, err := st.CreateRun(ctx, model.Run{
		Title: "release calm", State: model.RunRunning, Source: "api", Actor: "token:reader",
		Steps: []model.Step{{Key: "calm", Type: model.StepRelease, Package: "calm", Version: "2.0.0", State: model.StepRunning}},
	})
	if err != nil {
		t.Fatal(err)
	}
	url := fmt.Sprintf("%s/api/v1/runs/%d", auto.URL, id)
	state := func(b []byte) model.RunState {
		var r model.Run
		_ = json.Unmarshal(b, &r)
		return r.State
	}

	for _, bad := range []string{"soon", "-1s", "10m"} {
		if code, b := bearerGet(t, url+"?wait="+bad, reader); code != http.StatusBadRequest || !strings.Contains(string(b), `"code":"bad_request"`) {
			t.Errorf("wait=%s = %d %s", bad, code, b)
		}
	}

	start := time.Now()
	if code, b := bearerGet(t, url+"?wait=200ms", reader); code != http.StatusOK || state(b) != model.RunRunning || time.Since(start) < 200*time.Millisecond {
		t.Errorf("a wait without change = %d %s after %v", code, b, time.Since(start))
	}

	// Another run's notice does not end the wait; the run's own does.
	go func() {
		time.Sleep(100 * time.Millisecond)
		broker.Publish(observe.Notice{Runs: []int64{id + 1}})
		time.Sleep(100 * time.Millisecond)
		_ = st.FinishRun(ctx, id, model.RunDone)
		broker.Publish(observe.Notice{Packages: []string{"calm"}, Runs: []int64{id}})
	}()
	start = time.Now()
	code, b := bearerGet(t, url+"?wait=60s", reader)
	if took := time.Since(start); code != http.StatusOK || state(b) != model.RunDone || took < 200*time.Millisecond || took > 5*time.Second {
		t.Errorf("a wait ended by the run's change = %d %s after %v", code, b, took)
	}

	start = time.Now()
	if code, b := bearerGet(t, url+"?wait=60s", reader); code != http.StatusOK || state(b) != model.RunDone || time.Since(start) > time.Second {
		t.Errorf("a wait on an ended run = %d %s after %v", code, b, time.Since(start))
	}
}

func TestWaitUntilEnd(t *testing.T) {
	_, auto, st, broker := newServers(t)
	reader := issue(t, token.Service{Store: st}, "reader", access.Read)
	ctx := context.Background()
	id, err := st.CreateRun(ctx, model.Run{Title: "release calm", State: model.RunRunning, Source: "api", Actor: "token:reader"})
	if err != nil {
		t.Fatal(err)
	}
	url := fmt.Sprintf("%s/api/v1/runs/%d", auto.URL, id)
	if code, b := bearerGet(t, url+"?wait=1s&until=later", reader); code != http.StatusBadRequest {
		t.Errorf("until=later = %d %s", code, b)
	}

	// A change that does not end the run does not end the wait; the end does.
	go func() {
		time.Sleep(100 * time.Millisecond)
		broker.Publish(observe.Notice{Runs: []int64{id}})
		time.Sleep(200 * time.Millisecond)
		_ = st.FinishRun(ctx, id, model.RunFailed)
		broker.Publish(observe.Notice{Runs: []int64{id}})
	}()
	start := time.Now()
	code, b := bearerGet(t, url+"?wait=60s&until=end", reader)
	var r model.Run
	_ = json.Unmarshal(b, &r)
	if took := time.Since(start); code != http.StatusOK || r.State != model.RunFailed || took < 300*time.Millisecond || took > 5*time.Second {
		t.Errorf("a wait until the end = %d %s after %v", code, b, took)
	}
}
