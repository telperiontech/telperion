package remote

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestNew(t *testing.T) {
	for _, c := range []struct{ url, token, want string }{
		{"", "t", "set BEACON_URL"},
		{"beacon.example.com", "t", "not an http(s) URL"},
		{"ftp://beacon.example.com", "t", "not an http(s) URL"},
		{"https://beacon.example.com", "", "set BEACON_TOKEN"},
	} {
		if _, err := New(c.url, c.token); err == nil || !strings.Contains(err.Error(), c.want) {
			t.Errorf("New(%q, %q) = %v, want %q", c.url, c.token, err, c.want)
		}
	}
}

func TestDoError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret" || r.URL.Path != "/api/v1/runs" {
			t.Errorf("request %s %s", r.Header.Get("Authorization"), r.URL.Path)
		}
		w.Header().Set("Retry-After", "3")
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"error":"not allowed","code":"forbidden","refusals":["calm is not one of this token's packages"]}`))
	}))
	defer srv.Close()
	c, err := New(srv.URL+"/", "secret")
	if err != nil {
		t.Fatal(err)
	}
	err = c.Do(context.Background(), http.MethodPost, "/api/v1/runs", map[string]string{}, nil)
	var e *Error
	if !errors.As(err, &e) || e.Status != 403 || e.Code != "forbidden" || len(e.Refusals) != 1 || e.RetryAfter.Seconds() != 3 {
		t.Fatalf("err = %#v", err)
	}
}

// TestFollow: the run as it is, a rate-limited wait sent again, a change,
// the end; the waits ask the server to wait.
func TestFollow(t *testing.T) {
	answers := []struct {
		status int
		body   string
	}{
		{200, `{"id":7,"state":"running","steps":[{"key":"a","state":"running"}]}`},
		{429, `{"error":"slow down","code":"rate_limited"}`},
		{200, `{"id":7,"state":"running","steps":[{"key":"a","state":"done"}]}`},
		{200, `{"id":7,"state":"failed","steps":[{"key":"a","state":"failed"}]}`},
		{500, `unexpected`},
	}
	var queries []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		a := answers[min(len(queries), len(answers)-1)]
		queries = append(queries, r.URL.RawQuery)
		w.Header().Set("Retry-After", "0")
		w.WriteHeader(a.status)
		_, _ = w.Write([]byte(a.body))
	}))
	defer srv.Close()
	c, _ := New(srv.URL, "secret")
	var got []string
	for r, err := range c.Follow(context.Background(), 7) {
		if err != nil {
			t.Fatal(err)
		}
		got = append(got, string(r.State)+"/"+string(r.Steps[0].State))
	}
	if want := []string{"running/running", "running/done", "failed/failed"}; !slices.Equal(got, want) {
		t.Errorf("followed %v, want %v", got, want)
	}
	if want := []string{"", "wait=1m0s", "wait=1m0s", "wait=1m0s"}; !slices.Equal(queries, want) {
		t.Errorf("queries %q, want %q", queries, want)
	}
}

func TestFollowError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, `{"error":"no run 9","code":"not_found"}`, http.StatusNotFound)
	}))
	defer srv.Close()
	c, _ := New(srv.URL, "secret")
	n := 0
	for r, err := range c.Follow(context.Background(), 9) {
		n++
		if e := (*Error)(nil); !errors.As(err, &e) || e.Code != "not_found" || r.State != model.RunState("") {
			t.Errorf("yield %v %v", r, err)
		}
	}
	if n != 1 {
		t.Errorf("%d yields, want 1", n)
	}
}
