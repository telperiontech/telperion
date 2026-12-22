package githubapp

import (
	"context"
	"errors"
	"io"
	"net/http"
	"testing"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

func TestDo(t *testing.T) {
	f, app := newFake(t)
	f.HandleFunc("GET /repos/acme/app/actions/runs", func(w http.ResponseWriter, r *http.Request) {
		h := r.Header
		if h.Get("Authorization") != "Bearer t" || h.Get("Accept") != "application/vnd.github+json" || h.Get("X-GitHub-Api-Version") == "" {
			t.Errorf("headers = %v", h)
		}
		if h.Get("If-None-Match") == `"v1"` {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"v1"`)
		_, _ = w.Write([]byte(`{"total_count": 5}`))
	})
	f.HandleFunc("POST /echo", func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		if string(b) != `{"a":1}` || r.Header.Get("Content-Type") != "application/json" || r.Header.Get("Authorization") != "" {
			t.Errorf("body %s, headers %v", b, r.Header)
		}
		w.WriteHeader(http.StatusNoContent)
	})
	ctx := context.Background()
	call := Call{Path: "/repos/acme/app/actions/runs?per_page=100", Token: "t", ETagKey: "runs"}
	var out struct {
		Total int `json:"total_count"`
	}
	if err := app.api.Do(ctx, call, &out); err != nil || out.Total != 5 {
		t.Fatalf("first = %+v %v", out, err)
	}
	if err := app.api.Do(ctx, call, &out); !errors.Is(err, httpclient.ErrNotModified) {
		t.Errorf("second = %v, want ErrNotModified", err)
	}
	if err := app.api.Do(ctx, Call{Method: http.MethodPost, Path: "/echo", Body: map[string]int{"a": 1}}, nil); err != nil {
		t.Errorf("post = %v", err)
	}
}

func TestLocation(t *testing.T) {
	f, app := newFake(t)
	f.HandleFunc("GET /logs", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Location", "/signed?sig=x")
		w.WriteHeader(http.StatusFound)
	})
	f.HandleFunc("GET /plain", func(w http.ResponseWriter, r *http.Request) {})
	loc, err := app.api.Location(context.Background(), Call{Path: "/logs", Token: "t"})
	if err != nil || loc != app.api.URL+"/signed?sig=x" {
		t.Errorf("location = %q %v", loc, err)
	}
	if _, err := app.api.Location(context.Background(), Call{Path: "/plain"}); err == nil {
		t.Error("an answer without a redirect was accepted")
	}
}
