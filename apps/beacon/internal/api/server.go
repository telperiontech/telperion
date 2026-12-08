// Package api serves the admin listener: the JSON API and SSE stream under
// /api (session cookie or HTTP Basic with the admin password), and the
// embedded UI for everything else. Cross-origin writes are refused
// (http.CrossOriginProtection).
package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/changelog"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/ratelimit"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

// Options configure the admin handler.
type Options struct {
	Views  Views
	Store  *store.Store
	Auth   *session.Auth
	Broker *observe.Broker
	Status func() []observe.JobStatus
	Plans  plan.Env
	// Changelogs compiles packages' changelogs from their releases.
	Changelogs changelog.Env
	Runner     Runner
	// Limits is the automation API's rate limit per token; nil: 60 requests a
	// minute after a burst of 20.
	Limits *ratelimit.Limiter
	// Tokens issues API tokens for the automation API (NewAutomation).
	Tokens token.Service
	UI     http.Handler
	Log    *slog.Logger
	// ConfigFile is BEACON_CONFIG, shown on the Config page; empty when not set.
	ConfigFile string
	// Version is the running binary's version ("dev" in a local build), shown
	// in the UI's footer.
	Version string
	// LogEvery is how often a watched deployment's log is read; default 3 s.
	LogEvery time.Duration
}

type server struct {
	Options
	// limits is the automation API's rate limit per token (nil on the admin API).
	limits *ratelimit.Limiter
}

// New builds the admin handler.
func New(o Options) http.Handler {
	s := server{Options: o}
	api := http.NewServeMux()
	api.HandleFunc("GET /api/overview", s.overview)
	api.HandleFunc("GET /api/packages/{name}", s.pkg)
	api.HandleFunc("GET /api/packages/{name}/events", s.packageEvents)
	api.HandleFunc("GET /api/packages/{name}/changelog", s.changelog)
	api.HandleFunc("GET /api/packages/{name}/changelog.md", s.changelogMarkdown)
	api.HandleFunc("GET /api/audit", s.audit)
	api.HandleFunc("GET /api/status", s.status)
	api.HandleFunc("GET /api/version", s.version)
	api.HandleFunc("GET /api/events", s.stream)
	api.HandleFunc("POST /api/actions/preview", s.preview)
	api.HandleFunc("POST /api/actions", s.start)
	api.HandleFunc("GET /api/runs", s.runs)
	api.HandleFunc("GET /api/runs/{id}", s.run)
	api.HandleFunc("GET /api/runs/{id}/timeline", s.timeline)
	api.HandleFunc("GET /api/runs/{id}/steps/{key}/logs/jobs/{job}", s.jobLog)
	api.HandleFunc("GET /api/runs/{id}/steps/{key}/logs/deploy", s.deployLog)
	api.HandleFunc("POST /api/runs/{id}/cancel", s.cancel)
	api.HandleFunc("POST /api/runs/{id}/resume", s.resume)
	api.HandleFunc("GET /api/recipes", s.recipes)
	api.HandleFunc("PUT /api/recipes/{name}", s.saveRecipe)
	api.HandleFunc("DELETE /api/recipes/{name}", s.deleteRecipe)
	api.HandleFunc("POST /api/recipes/yaml", s.recipeYAML)
	api.HandleFunc("GET /api/config", s.config)
	api.HandleFunc("GET /api/config.yaml", s.configDownload)
	api.HandleFunc("GET /api/config/file", s.configFile)
	api.HandleFunc("GET /api/tokens", s.tokens)
	api.HandleFunc("POST /api/tokens", s.createToken)
	api.HandleFunc("POST /api/tokens/{name}/revoke", s.revokeToken)
	api.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "no such endpoint")
	})
	deny := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusUnauthorized, "log in first")
	})

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/session", s.session)
	mux.HandleFunc("POST /api/login", s.login)
	mux.HandleFunc("POST /api/logout", s.logout)
	mux.Handle("/api/", o.Auth.Require(api, deny))
	mux.Handle("/", readOnly(o.UI))
	return securityHeaders(http.NewCrossOriginProtection().Handler(mux))
}

// readOnly allows GET and HEAD only (the UI's files).
func readOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// csp allows only Beacon's own files; Angular component styles are inline
// <style> elements.
const csp = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
	"connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}

// overview answers every package with its newest version, gaps, unreleased
// changes, possible actions and active run; stuck gaps first.
func (s server) overview(w http.ResponseWriter, r *http.Request) {
	o, err := s.Views.Overview(r.Context())
	s.respond(w, o, err)
}

// pkg answers a package: every version with its chain, recent events and runs.
func (s server) pkg(w http.ResponseWriter, r *http.Request) {
	d, err := s.Views.Package(r.Context(), r.PathValue("name"))
	s.respond(w, d, err)
}

// packageEvents answers a package's older events, page by page.
func (s server) packageEvents(w http.ResponseWriter, r *http.Request) {
	before, limit := paging(r)
	evs, err := s.Store.Events(r.Context(), r.PathValue("name"), before, limit)
	s.respond(w, evs, err)
}

func (s server) audit(w http.ResponseWriter, r *http.Request) {
	before, limit := paging(r)
	f := store.AuditFilter{Source: r.URL.Query().Get("source"), Actor: r.URL.Query().Get("actor")}
	entries, err := s.Store.ListAudit(r.Context(), f, before, limit)
	s.respond(w, entries, err)
}

// status answers the poll jobs: tier, last and next poll, last error.
func (s server) status(w http.ResponseWriter, _ *http.Request) {
	s.respond(w, s.Status(), nil)
}

// paging reads ?before=<id>&limit=<n> (limit 1..200, default 50).
func paging(r *http.Request) (before int64, limit int) {
	before, _ = strconv.ParseInt(r.URL.Query().Get("before"), 10, 64)
	limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || limit < 1 {
		limit = 50
	}
	return before, min(limit, 200)
}

func (s server) respond(w http.ResponseWriter, v any, err error) {
	switch {
	case errors.Is(err, context.Canceled):
		// the client is gone; nobody reads an answer
	case errors.Is(err, ErrNotFound):
		writeError(w, http.StatusNotFound, "not found")
	case err != nil:
		s.Log.Error("api request failed", "err", err)
		writeError(w, http.StatusInternalServerError, "internal error")
	default:
		writeJSON(w, http.StatusOK, v)
	}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

// writeError answers {"error": msg, "code": ...}: the message for people, the
// code (from the status) for programs.
func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg, "code": errorCode(status)})
}

// errorCodes are the stable error codes of the JSON APIs, by HTTP status.
var errorCodes = map[int]string{
	http.StatusBadRequest:           "bad_request",
	http.StatusUnauthorized:         "unauthorized",
	http.StatusForbidden:            "forbidden",
	http.StatusNotFound:             "not_found",
	http.StatusConflict:             "conflict",
	http.StatusUnprocessableEntity:  "invalid",
	http.StatusPreconditionRequired: "confirmation_required",
	http.StatusTooManyRequests:      "rate_limited",
	http.StatusInternalServerError:  "internal",
	http.StatusBadGateway:           "upstream",
}

func errorCode(status int) string {
	if c, ok := errorCodes[status]; ok {
		return c
	}
	return "error"
}
