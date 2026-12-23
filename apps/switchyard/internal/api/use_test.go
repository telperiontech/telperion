package api

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

func TestUse(t *testing.T) {
	h, _ := withJobs(t)
	for query, want := range map[string]int{"?days=1": 3, "?days=7": 3, "?days=30": 3} {
		w := call(h, http.MethodGet, "/api/use"+query, "", admin)
		var got useReport
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || w.Code != http.StatusOK || got.Total.Jobs.Finished != want {
			t.Fatalf("%s = %d %s, want %d jobs", query, w.Code, w.Body, want)
		}
		if got.Total.Jobs.Failed != 1 || len(got.Places) != 1 || got.Places[0].Time.Since != nil || got.Repos[0].Jobs.Seconds != 180 {
			t.Errorf("%s = %s", query, w.Body)
		}
	}
	for _, query := range []string{"", "?days=2", "?days=-1", "?days=7d"} {
		if got := call(h, http.MethodGet, "/api/use"+query, "", admin).Code; got != http.StatusBadRequest {
			t.Errorf("%q = %d", query, got)
		}
	}
	if got := call(h, http.MethodGet, "/api/use?days=1", ""); got.Code != http.StatusUnauthorized || strings.Contains(got.Body.String(), "acme") {
		t.Errorf("without a session = %d %s", got.Code, got.Body)
	}
}

func TestUseWithoutGitHub(t *testing.T) {
	st, err := store.Open(context.Background(), ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	h := NewAdmin(AdminOptions{
		Registry: machines.New(machines.Options{Names: []string{"laptop"}}), History: st, UI: http.NotFoundHandler(), Log: slog.New(slog.DiscardHandler),
		Auth: &session.Auth{Password: password, Key: []byte("key"), Cookie: "s", AllowBasic: true},
	})
	w := call(h, http.MethodGet, "/api/use?days=7", "", admin)
	if body := w.Body.String(); w.Code != http.StatusOK || !strings.Contains(body, `"name":"laptop"`) || strings.Contains(body, `"jobs"`) {
		t.Errorf("%d %s", w.Code, body)
	}
}
