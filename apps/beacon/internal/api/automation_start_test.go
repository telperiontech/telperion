package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
)

// release is a start the fake platform can do: calm 2.0.0, whose tag exists
// (adopted).
const release = `{"kind": "release", "package": "calm", "version": "2.0.0"}`

func issuePolicy(t *testing.T, st *store.Store, name string, p access.Policy) string {
	t.Helper()
	secret, _, err := token.Service{Store: st}.Issue(context.Background(), name, p, nil)
	if err != nil {
		t.Fatal(err)
	}
	return secret
}

func bearerDo(t *testing.T, method, url, secret, body string, header ...string) (int, map[string]json.RawMessage, http.Header) {
	t.Helper()
	req, _ := http.NewRequest(method, url, strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+secret)
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var out map[string]json.RawMessage
	_ = json.Unmarshal(b, &out)
	return resp.StatusCode, out, resp.Header
}

func TestAutomationStart(t *testing.T) {
	_, auto, st, _ := newServers(t)
	starter := issuePolicy(t, st, "starter", access.Policy{Scopes: []access.Scope{access.Start, access.Read}})
	other := issuePolicy(t, st, "other-pkgs", access.Policy{Scopes: []access.Scope{access.Start}, Packages: []string{"stuck"}})
	reader := issuePolicy(t, st, "reader", access.Policy{Scopes: []access.Scope{access.Read}})
	runs := auto.URL + "/api/v1/runs"

	if code, out, _ := bearerDo(t, http.MethodPost, runs, reader, release); code != http.StatusForbidden {
		t.Errorf("start without the start scope = %d %s", code, out["error"])
	}

	// The preview tells what the policy refuses; a start of it is refused.
	code, out, _ := bearerDo(t, http.MethodPost, auto.URL+"/api/v1/preview", other, release)
	if code != http.StatusOK || !strings.Contains(string(out["refusals"]), `package \"calm\"`) || out["fingerprint"] == nil {
		t.Errorf("preview for a token limited to other packages = %d %v", code, out)
	}
	code, out, _ = bearerDo(t, http.MethodPost, runs, other, release)
	if code != http.StatusForbidden || out["refusals"] == nil || out["preview"] == nil {
		t.Errorf("start beyond the token's packages = %d %v", code, out)
	}
	if entries, _ := st.ListAudit(context.Background(), store.AuditFilter{Actor: "token:other-pkgs"}, 0, 5); len(entries) != 1 || entries[0].Action != "run.refused" {
		t.Errorf("refusal audit = %+v", entries)
	}

	code, out, _ = bearerDo(t, http.MethodPost, runs, starter, `{"kind": "release", "package": "calm", "version": "2.0.0", "expect": "stale"}`)
	if code != http.StatusConflict || out["preview"] == nil {
		t.Errorf("start with a stale expect = %d %v", code, out)
	}

	code, out, _ = bearerDo(t, http.MethodPost, runs, starter, release)
	if code != http.StatusCreated {
		t.Fatalf("start = %d %v", code, out)
	}
	var id int64
	_ = json.Unmarshal(out["run"], &id)
	run, err := st.Run(context.Background(), id)
	if err != nil || run.Source != "api" || run.Actor != "token:starter" || run.Steps[0].Version != "2.0.0" {
		t.Errorf("run = %+v %v", run, err)
	}

	if code, out, _ := bearerDo(t, http.MethodPost, runs, starter, `{"kind": "release", "package": "calm", "bump": "patch", "confirm": {}}`); code != http.StatusBadRequest {
		t.Errorf("an unknown field = %d %v", code, out)
	}
}

func TestAutomationIdempotency(t *testing.T) {
	_, auto, st, _ := newServers(t)
	starter := issuePolicy(t, st, "starter", access.Policy{Scopes: []access.Scope{access.Start}})
	runs := auto.URL + "/api/v1/runs"
	key := []string{"Idempotency-Key", "ci-run-42-attempt-1"}

	code, out, _ := bearerDo(t, http.MethodPost, runs, starter, release, key...)
	if code != http.StatusCreated {
		t.Fatalf("first start = %d %v", code, out)
	}
	first := string(out["run"])
	code, out, _ = bearerDo(t, http.MethodPost, runs, starter, release, key...)
	if code != http.StatusOK || string(out["run"]) != first || string(out["replayed"]) != "true" {
		t.Errorf("retry = %d %v (want run %s)", code, out, first)
	}
	if all, _ := st.ListRuns(context.Background(), 0, 10); len(all) != 1 {
		t.Errorf("%d runs after a retry", len(all))
	}
	if code, out, _ := bearerDo(t, http.MethodPost, runs, starter, `{"kind": "release", "package": "calm", "version": "2.0.1"}`, key...); code != http.StatusUnprocessableEntity {
		t.Errorf("the key with another request = %d %v", code, out)
	}

	// A start that did not start frees its key.
	stale := []string{"Idempotency-Key", "k2"}
	if code, _, _ := bearerDo(t, http.MethodPost, runs, starter, `{"kind": "release", "package": "calm", "version": "2.0.0", "expect": "x"}`, stale...); code != http.StatusConflict {
		t.Fatalf("stale start = %d", code)
	}
	if code, out, _ := bearerDo(t, http.MethodPost, runs, starter, `{"kind": "release", "package": "calm", "version": "2.0.0", "expect": "x"}`, stale...); code != http.StatusConflict {
		t.Errorf("the same failed request again = %d %v (its key must be free)", code, out)
	}
}

func TestAutomationControlAndRecipes(t *testing.T) {
	_, auto, st, _ := newServers(t)
	ctx := context.Background()
	controller := issuePolicy(t, st, "controller", access.Policy{Scopes: []access.Scope{access.Control}})
	elsewhere := issuePolicy(t, st, "elsewhere", access.Policy{Scopes: []access.Scope{access.Control, access.Recipes}, Packages: []string{"stuck"}})
	id, err := st.CreateRun(ctx, model.Run{
		Title: "release calm", State: model.RunRunning, Source: "ui", Actor: "admin",
		Steps: []model.Step{{Key: "calm", Type: model.StepRelease, Package: "calm", Version: "2.0.0", State: model.StepRunning}},
	})
	if err != nil {
		t.Fatal(err)
	}
	cancel := fmt.Sprintf("%s/api/v1/runs/%d/cancel", auto.URL, id)

	if code, _, _ := bearerDo(t, http.MethodPost, cancel, elsewhere, ""); code != http.StatusForbidden {
		t.Errorf("cancel of a run beyond the token's packages = %d", code)
	}
	if code, _, _ := bearerDo(t, http.MethodPost, fmt.Sprintf("%s/api/v1/runs/%d/cancel", auto.URL, id+9), controller, ""); code != http.StatusNotFound {
		t.Errorf("cancel of no run = %d", code)
	}
	if code, out, _ := bearerDo(t, http.MethodPost, cancel, controller, ""); code != http.StatusNoContent {
		t.Fatalf("cancel = %d %v", code, out)
	}
	if run, _ := st.Run(ctx, id); run.State != model.RunCancelled {
		t.Errorf("run state = %s", run.State)
	}
	if entries, _ := st.ListAudit(ctx, store.AuditFilter{Actor: "token:controller"}, 0, 5); len(entries) == 0 {
		t.Error("the cancel is not audited as the token")
	}

	steps := `{"steps": [{"key": "calm", "type": "release", "package": "calm", "version": "2.0.0"}]}`
	if code, out, _ := bearerDo(t, http.MethodPut, auto.URL+"/api/v1/recipes/mine", elsewhere, steps); code != http.StatusOK {
		t.Fatalf("save without a recipe limit = %d %v", code, out)
	}
	writer := issuePolicy(t, st, "writer", access.Policy{Scopes: []access.Scope{access.Recipes, access.Start}, Recipes: []string{"mine"}})
	if code, out, _ := bearerDo(t, http.MethodPut, auto.URL+"/api/v1/recipes/theirs", writer, steps); code != http.StatusForbidden {
		t.Errorf("saving a recipe beyond the token's recipes = %d %v", code, out)
	}
	if code, out, _ := bearerDo(t, http.MethodPut, auto.URL+"/api/v1/recipes/mine", writer, steps); code != http.StatusOK {
		t.Errorf("save = %d %v", code, out)
	}
	if code, _, _ := bearerDo(t, http.MethodDelete, auto.URL+"/api/v1/recipes/mine", controller, ""); code != http.StatusForbidden {
		t.Errorf("delete without the recipes scope = %d", code)
	}
	if code, _, _ := bearerDo(t, http.MethodDelete, auto.URL+"/api/v1/recipes/mine", writer, ""); code != http.StatusNoContent && code != http.StatusOK {
		t.Errorf("delete = %d", code)
	}
}

func TestAutomationRateLimit(t *testing.T) {
	_, auto, st, _ := newServersWith(t, nil)
	starter := issuePolicy(t, st, "starter", access.Policy{Scopes: []access.Scope{access.Start, access.Read}})
	other := issuePolicy(t, st, "other", access.Policy{Scopes: []access.Scope{access.Read}})

	// A start costs 10 of a burst of 20: the third is refused, bad bodies too.
	for i := range 2 {
		if code, _, _ := bearerDo(t, http.MethodPost, auto.URL+"/api/v1/runs", starter, "{"); code != http.StatusBadRequest {
			t.Fatalf("start %d = %d", i, code)
		}
	}
	code, out, h := bearerDo(t, http.MethodPost, auto.URL+"/api/v1/runs", starter, "{")
	if code != http.StatusTooManyRequests || string(out["code"]) != `"rate_limited"` || h.Get("Retry-After") == "" {
		t.Errorf("third start = %d %v %v", code, out, h)
	}
	if code, _, _ := bearerDo(t, http.MethodGet, auto.URL+"/api/v1/overview", other, ""); code != http.StatusOK {
		t.Errorf("another token is limited too: %d", code)
	}
}
