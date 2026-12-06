package alertmanager

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

var failedRun = model.Run{
	ID: 42, Title: "Release lib 1.2.0", State: model.RunFailed, Recipe: "wave",
	Steps: []model.Step{
		{Key: "lib", Type: model.StepRelease, Package: "lib", Version: "1.2.0", State: model.StepDone, Detail: "published"},
		{Key: "app", Type: model.StepDeploy, Package: "app", Version: "2.0.0", Target: "main", State: model.StepFailed, Detail: "health check failed"},
	},
}

func TestSend(t *testing.T) {
	var got []Alert
	var path, auth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path, auth = r.URL.Path, r.Header.Get("Authorization")
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Error(err)
		}
	}))
	defer srv.Close()
	t.Setenv("AM_TOKEN", "secret")
	am := catalog.Alertmanager{
		Name: "home", URL: srv.URL, Token: catalog.SecretRef{Env: "AM_TOKEN"},
		Labels: map[string]string{"receiver": "ntfy"}, ResolveAfter: time.Hour,
	}
	now := time.Unix(1_800_000_000, 0).UTC()
	err := Sender{Client: platform.New("test", time.Second)}.Send(context.Background(), am, failedRun, "https://beacon.example.com", now)
	if err != nil {
		t.Fatal(err)
	}
	if path != "/api/v2/alerts" || auth != "Bearer secret" || len(got) != 1 {
		t.Fatalf("path %q auth %q alerts %+v", path, auth, got)
	}
	a := got[0]
	want := map[string]string{"alertname": AlertName, "run": "42", "state": "failed", "severity": "critical", "recipe": "wave", "receiver": "ntfy"}
	for k, v := range want {
		if a.Labels[k] != v {
			t.Errorf("label %s = %q, want %q", k, a.Labels[k], v)
		}
	}
	if !a.StartsAt.Equal(now) || !a.EndsAt.Equal(now.Add(time.Hour)) || a.GeneratorURL != "https://beacon.example.com/runs/42" {
		t.Errorf("alert = %+v", a)
	}
	if a.Annotations["summary"] != "Release lib 1.2.0: failed" ||
		a.Annotations["description"] != "✓ release lib 1.2.0\n✗ deploy app 2.0.0 → main: health check failed" {
		t.Errorf("annotations = %q", a.Annotations)
	}
}

func TestSendBasicAuth(t *testing.T) {
	var user, pass string
	var ok bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, pass, ok = r.BasicAuth()
	}))
	defer srv.Close()
	t.Setenv("AM_PASSWORD", "pw")
	am := catalog.Alertmanager{
		Name: "home", URL: srv.URL, Username: "beacon", Password: catalog.SecretRef{Env: "AM_PASSWORD"}, ResolveAfter: time.Hour,
	}
	if err := (Sender{Client: platform.New("test", time.Second)}).Send(context.Background(), am, failedRun, "", time.Now()); err != nil {
		t.Fatal(err)
	}
	if !ok || user != "beacon" || pass != "pw" {
		t.Errorf("basic auth = %q %q %v", user, pass, ok)
	}
}

func TestSendError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "bad alert", http.StatusBadRequest)
	}))
	defer srv.Close()
	am := catalog.Alertmanager{Name: "home", URL: srv.URL, ResolveAfter: time.Hour}
	err := Sender{Client: platform.New("test", time.Second)}.Send(context.Background(), am, failedRun, "", time.Now())
	if err == nil || !strings.Contains(err.Error(), "400") {
		t.Fatalf("err = %v", err)
	}
}

func TestRunAlertKeepsOwnLabels(t *testing.T) {
	am := catalog.Alertmanager{Labels: map[string]string{"run": "x"}, ResolveAfter: time.Hour}
	a := RunAlert(am, model.Run{ID: 7, State: model.RunDone}, "", time.Now())
	if a.Labels["run"] != "7" || a.GeneratorURL != "" || a.Annotations["url"] != "" || am.Labels["run"] != "x" {
		t.Errorf("alert = %+v, config labels %v", a, am.Labels)
	}
}
