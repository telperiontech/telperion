// Package api has the handlers of the three listeners: agents (reports), admin
// (UI, JSON API, SSE) and internal (status, metrics, health).
package api

import (
	"context"
	"encoding/json"
	"log/slog"
	"math"
	"net/http"
	"strconv"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
	"github.com/telperiontech/telperion/libs/go-kit/audit"
	"github.com/telperiontech/telperion/libs/go-kit/ratelimit"
)

// AgentOptions configure the agents listener.
type AgentOptions struct {
	Registry *machines.Registry
	// ByToken finds the machine a token belongs to.
	ByToken func(token string) (machine string, ok bool)
	Log     *slog.Logger
	// Limits is the rate limit per machine; default ReportLimiter().
	Limits *ratelimit.Limiter
}

// ReportLimiter allows a machine a report a second after a burst of ten. The
// agent sends one every 15 s.
func ReportLimiter() *ratelimit.Limiter { return &ratelimit.Limiter{Rate: 1, Burst: 10} }

// NewAgents builds the agents listener: POST /agent/v1/report with a machine's
// bearer token. The token says which machine is reporting. An unknown token
// waits a second for its answer (go-kit apitoken).
func NewAgents(o AgentOptions) http.Handler {
	if o.Limits == nil {
		o.Limits = ReportLimiter()
	}
	guard := apitoken.Guard[string]{
		Lookup: func(_ context.Context, token string) (string, audit.Actor, error) {
			name, ok := o.ByToken(token)
			if !ok {
				return "", audit.Actor{}, apitoken.ErrUnknown
			}
			return name, audit.Actor{Source: "agent", Who: name}, nil
		},
		Deny: func(w http.ResponseWriter, r *http.Request, _ error) {
			o.Log.Warn("report refused: unknown token", "remote", r.RemoteAddr)
			writeError(w, http.StatusUnauthorized, "unknown token")
		},
	}
	mux := http.NewServeMux()
	mux.Handle("POST /agent/v1/report", guard.Require(http.HandlerFunc(o.report)))
	return mux
}

// report takes one machines.Report. Fields it does not know are ignored, so a
// newer agent can report to an older server.
func (o AgentOptions) report(w http.ResponseWriter, r *http.Request) {
	name, _ := apitoken.Caller[string](r.Context())
	if ok, wait := o.Limits.Allow(name, 1); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too many reports")
		return
	}
	var rep machines.Report
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&rep); err != nil {
		writeError(w, http.StatusBadRequest, "send a JSON report")
		return
	}
	if err := rep.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	o.Registry.Report(name, rep)
	w.WriteHeader(http.StatusNoContent)
}
