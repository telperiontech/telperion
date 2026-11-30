package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
)

// TestTokens creates a token in the admin API, uses it on /api/v1 and
// revokes it.
func TestTokens(t *testing.T) {
	srv, auto, st, _ := newServers(t)

	call := func(base, method, path, body, bearer string) (int, []byte) {
		req, _ := http.NewRequest(method, base+path, strings.NewReader(body))
		if bearer == "" {
			req.SetBasicAuth("admin", "a long admin password")
		} else {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(resp.Body)
		return resp.StatusCode, b
	}

	if code, b := call(srv.URL, http.MethodPost, "/api/tokens", `{"name": "bot", "policy": {"scopes": []}}`, ""); code != http.StatusUnprocessableEntity ||
		!strings.Contains(string(b), "at least one scope") {
		t.Errorf("a token without scopes = %d %s", code, b)
	}
	code, b := call(srv.URL, http.MethodPost, "/api/tokens",
		`{"name": "bot", "policy": {"scopes": ["read", "start"], "packages": ["calm"]}, "expiresInDays": 30}`, "")
	var created struct {
		Token  tokenView `json:"token"`
		Secret string    `json:"secret"`
	}
	if err := json.Unmarshal(b, &created); err != nil || code != http.StatusCreated || !token.Format.Valid(created.Secret) ||
		created.Token.Hint == "" || created.Token.Expires == nil || created.Token.State != "active" {
		t.Fatalf("create = %d %s", code, b)
	}

	code, b = call(srv.URL, http.MethodGet, "/api/tokens", "", "")
	if code != http.StatusOK || strings.Contains(string(b), created.Secret) || !strings.Contains(string(b), `"hint":"`+created.Token.Hint) {
		t.Errorf("list = %d %s", code, b)
	}

	if code, _ := call(auto.URL, http.MethodGet, "/api/v1/whoami", "", ""); code != http.StatusUnauthorized {
		t.Errorf("whoami with the admin password = %d", code)
	}
	code, b = call(auto.URL, http.MethodGet, "/api/v1/whoami", "", created.Secret)
	var who token.Caller
	if err := json.Unmarshal(b, &who); err != nil || code != http.StatusOK || who.Name != "bot" || who.Kind != token.KindBeacon || len(who.Policy.Scopes) != 2 {
		t.Fatalf("whoami = %d %s", code, b)
	}
	if code, b := call(auto.URL, http.MethodGet, "/api/v1/nothing", "", created.Secret); code != http.StatusNotFound || !strings.Contains(string(b), `"code":"not_found"`) {
		t.Errorf("unknown endpoint = %d %s", code, b)
	}

	if code, _ := call(srv.URL, http.MethodPost, "/api/tokens/bot/revoke", "", ""); code != http.StatusNoContent {
		t.Fatalf("revoke = %d", code)
	}
	if code, b := call(auto.URL, http.MethodGet, "/api/v1/whoami", "", created.Secret); code != http.StatusUnauthorized || !strings.Contains(string(b), `"code":"unauthorized"`) {
		t.Errorf("whoami after revoke = %d %s", code, b)
	}
	if code, _ := call(srv.URL, http.MethodPost, "/api/tokens/bot/revoke", "", ""); code != http.StatusNotFound {
		t.Errorf("revoke again = %d", code)
	}

	entries, _ := st.ListAudit(t.Context(), store.AuditFilter{Actor: "admin@"}, 0, 10)
	actions := []string{}
	for _, e := range entries {
		actions = append(actions, e.Action)
	}
	if strings.Join(actions, ",") != "token.revoke,token.create" {
		t.Errorf("audit = %v", actions)
	}
	if none, _ := st.ListAudit(t.Context(), store.AuditFilter{Source: "mcp"}, 0, 10); len(none) != 0 {
		t.Errorf("source filter: %v", none)
	}
}
