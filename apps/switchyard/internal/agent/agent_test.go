package agent

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

func runscaler(t *testing.T, code int, body string) Runscaler {
	t.Helper()
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(code)
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(s.Close)
	return Runscaler{URL: s.URL + "/healthz", Client: s.Client()}
}

func TestRunscaler(t *testing.T) {
	// As runscaler 0.26 answers.
	got, err := runscaler(t, 200, `{"status":"ok","version":"0.26.2","scale_sets":[{"name":"a","ready":true,"busy":2,"provisioning":1},{"name":"b","ready":false}],"capacity":{"limit":6,"in_use":3}}`).Slots(context.Background())
	if want := (Slots{Busy: 3, Capacity: 6, Sets: map[string]ScaleSet{"a": {Busy: 3, Ready: true}, "b": {}}}); err != nil || !reflect.DeepEqual(got, want) {
		t.Errorf("slots = %+v, %v; want %+v", got, err, want)
	}
	for _, c := range []struct {
		code int
		body string
	}{{503, `{"capacity":{"limit":6}}`}, {200, `{"status":"ok"}`}, {200, `<html>`}} {
		if got, err := runscaler(t, c.code, c.body).Slots(context.Background()); err == nil {
			t.Errorf("%d %s = %+v, want an error", c.code, c.body, got)
		}
	}
}

// failingSource fails, and power cannot be read: nothing may be routed here.
func TestMeasureFailsClosed(t *testing.T) {
	var log bytes.Buffer
	a := &Agent{
		Power:    func(context.Context) (machines.Power, error) { return machines.AC, errors.New("no pmset") },
		Capacity: runscaler(t, 503, ""), Version: "1.2.3", Log: slog.New(slog.NewTextHandler(&log, nil)),
	}
	want := machines.Report{Power: machines.Unknown, Version: "1.2.3"}
	for range 3 {
		if got := a.Measure(context.Background()); !reflect.DeepEqual(got, want) {
			t.Fatalf("report = %+v, want %+v", got, want)
		}
	}
	if n := strings.Count(log.String(), "\n"); n != 2 {
		t.Errorf("logged %d lines, want one per problem:\n%s", n, log.String())
	}
}

func TestRunRetries(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	sent := 0
	a := &Agent{
		Power:    func(context.Context) (machines.Power, error) { return machines.AC, nil },
		Capacity: runscaler(t, 200, `{"capacity":{"limit":1,"in_use":0}}`),
		Log:      slog.New(slog.DiscardHandler), Every: time.Millisecond,
		Send: func(context.Context, machines.Report) error {
			sent++
			if sent == 5 {
				cancel()
			}
			return errors.New("down")
		},
	}
	a.Run(ctx)
	if sent != 5 {
		t.Errorf("sent %d reports, want 5", sent)
	}
}

func TestWait(t *testing.T) {
	a := &Agent{}
	if got := a.wait(0); got != ReportEvery {
		t.Errorf("after a report: %v", got)
	}
	for failures, most := range map[int]time.Duration{1: time.Second, 2: 2 * time.Second, 4: 8 * time.Second, 5: ReportEvery, 1000: ReportEvery} {
		if got := a.wait(failures); got > most || got < most*3/4-1 {
			t.Errorf("after %d failures: %v, want up to %v", failures, got, most)
		}
	}
}

func TestSendShowsARedirect(t *testing.T) {
	s := httptest.NewServer(http.RedirectHandler("https://elsewhere.example.com/", http.StatusMovedPermanently))
	defer s.Close()
	err := Client{URL: s.URL, HTTP: NewHTTPClient()}.Send(context.Background(), machines.Report{})
	if err == nil || !strings.Contains(err.Error(), "301") {
		t.Errorf("err = %v, want the 301", err)
	}
}

func TestReadSettings(t *testing.T) {
	env := map[string]string{"SWITCHYARD_URL": "https://yard.example.com", "SWITCHYARD_AGENT_TOKEN": "t", "SWITCHYARD_RUNSCALER_URL": "http://localhost:8080/healthz"}
	got, err := ReadSettings(func(k string) string { return env[k] }, os.ReadFile)
	if want := (Settings{URL: env["SWITCHYARD_URL"], Token: "t", RunscalerURL: env["SWITCHYARD_RUNSCALER_URL"]}); err != nil || !reflect.DeepEqual(got, want) {
		t.Errorf("settings = %+v, %v", got, err)
	}
	_, err = ReadSettings(func(string) string { return "" }, os.ReadFile)
	for name := range env {
		if err == nil || !strings.Contains(err.Error(), name) {
			t.Errorf("no word of %s in %v", name, err)
		}
	}
}
