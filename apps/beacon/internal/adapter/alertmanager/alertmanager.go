// Package alertmanager reports finished plan runs to a Prometheus
// Alertmanager: one alert per run, POSTed to /api/v2/alerts. The alert fires
// at once and resolves by itself after ResolveAfter, so a receiver with
// send_resolved: false (e.g. ntfy) sends one message per run.
package alertmanager

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"net/http"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
	"github.com/telperiontech/telperion/apps/beacon/internal/secret"
)

// AlertName is the alertname of every alert Beacon sends.
const AlertName = "BeaconRun"

// Alert is an alert of Alertmanager's API v2 (postableAlert).
type Alert struct {
	Labels       map[string]string `json:"labels"`
	Annotations  map[string]string `json:"annotations"`
	StartsAt     time.Time         `json:"startsAt"`
	EndsAt       time.Time         `json:"endsAt"`
	GeneratorURL string            `json:"generatorURL,omitempty"`
}

// Sender posts alerts.
type Sender struct {
	Client *platform.Client
}

// Send posts the alert of a finished run to am. webURL is Beacon's admin UI
// ("" for no link).
func (s Sender) Send(ctx context.Context, am catalog.Alertmanager, run model.Run, webURL string, now time.Time) error {
	body, err := json.Marshal([]Alert{RunAlert(am, run, webURL, now)})
	if err != nil {
		return err
	}
	h := http.Header{}
	h.Set("Content-Type", "application/json")
	if err := authorize(h, am); err != nil {
		return err
	}
	return s.Client.Do(ctx, platform.Request{Method: http.MethodPost, URL: am.URL + "/api/v2/alerts", Header: h, Body: bytes.NewReader(body)},
		func(resp *http.Response) error { _, err := io.Copy(io.Discard, resp.Body); return err })
}

// authorize sets the Authorization header of am's credentials, if any.
func authorize(h http.Header, am catalog.Alertmanager) error {
	switch {
	case !am.Token.IsZero():
		token, err := secret.Value(am.Token)
		if err != nil {
			return err
		}
		h.Set("Authorization", "Bearer "+token)
	case am.Username != "":
		password, err := secret.Value(am.Password)
		if err != nil {
			return err
		}
		h.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(am.Username+":"+password)))
	}
	return nil
}

// RunAlert is the alert of a finished run. Its labels name the run and its
// outcome, so every run (and a resumed run's new outcome) is an alert of its
// own; the configured labels come first and cannot replace them.
func RunAlert(am catalog.Alertmanager, run model.Run, webURL string, now time.Time) Alert {
	labels := maps.Clone(am.Labels)
	if labels == nil {
		labels = map[string]string{}
	}
	maps.Copy(labels, map[string]string{
		"alertname": AlertName,
		"run":       fmt.Sprint(run.ID),
		"state":     string(run.State),
		"severity":  severity[run.State],
	})
	if run.Recipe != "" {
		labels["recipe"] = run.Recipe
	}
	link := ""
	if webURL != "" {
		link = fmt.Sprintf("%s/runs/%d", webURL, run.ID)
	}
	annotations := map[string]string{
		"summary":     fmt.Sprintf("%s: %s", run.Title, run.State),
		"description": description(run),
	}
	if link != "" {
		annotations["url"] = link
	}
	return Alert{Labels: labels, Annotations: annotations, StartsAt: now, EndsAt: now.Add(am.ResolveAfter), GeneratorURL: link}
}

var severity = map[model.RunState]string{
	model.RunDone: "info", model.RunCancelled: "warning", model.RunFailed: "critical",
}

var mark = map[model.StepState]string{
	model.StepDone: "✓", model.StepFailed: "✗", model.StepSkipped: "–", model.StepCancelled: "⊘",
}

// description lists the run's steps, one line each, with the detail of
// those that did not finish done.
func description(run model.Run) string {
	lines := make([]string, 0, len(run.Steps))
	for _, st := range run.Steps {
		line := fmt.Sprintf("%s %s", or(mark[st.State], "·"), stepLabel(st))
		if st.State != model.StepDone && st.Detail != "" {
			line += ": " + st.Detail
		}
		lines = append(lines, line)
	}
	return strings.Join(lines, "\n")
}

func stepLabel(st model.Step) string {
	parts := []string{string(st.Type), st.Package}
	if st.Version != "" {
		parts = append(parts, st.Version)
	}
	if st.Target != "" {
		parts = append(parts, "→ "+st.Target)
	}
	return strings.Join(parts, " ")
}

func or(s, def string) string {
	if s == "" {
		return def
	}
	return s
}
