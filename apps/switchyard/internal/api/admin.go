package api

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"

	"github.com/telperiontech/telperion/apps/switchyard/internal/decisions"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

// AdminOptions configure the admin listener.
type AdminOptions struct {
	Registry *machines.Registry
	Jobs     *jobs.Board // nil without a github section in the config
	History  History
	// Decisions are what runner-route said, shown with the waiting jobs.
	Decisions *decisions.Log
	// HistoryDays is how long the history is kept.
	HistoryDays int
	Auth        *session.Auth
	UI          http.Handler
	Log         *slog.Logger
	Version     string
	Demo        bool // the machines are made up; the UI says so
}

// NewAdmin builds the admin listener: the JSON API and SSE stream under /api
// (session cookie, or HTTP Basic with the admin password) and the embedded UI
// for everything else. Cross-origin writes are refused.
func NewAdmin(o AdminOptions) http.Handler {
	api := http.NewServeMux()
	api.HandleFunc("GET /api/machines", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, http.StatusOK, o.now()) })
	api.HandleFunc("GET /api/events", o.stream)
	api.HandleFunc("GET /api/version", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"version": o.Version, "demo": o.Demo, "jobs": o.Jobs != nil})
	})
	api.HandleFunc("GET /api/use", o.use)
	if o.Jobs != nil {
		api.HandleFunc("GET /api/jobs", o.history)
		api.HandleFunc("GET /api/jobs/filters", o.filters)
	}
	api.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "no such endpoint")
	})
	deny := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusUnauthorized, "log in first")
	})

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]bool{"authenticated": o.Auth.Valid(r)})
	})
	mux.HandleFunc("POST /api/login", o.login)
	mux.HandleFunc("POST /api/logout", func(w http.ResponseWriter, r *http.Request) {
		o.Auth.Logout(w, r)
		w.WriteHeader(http.StatusNoContent)
	})
	mux.Handle("/api/", o.Auth.Require(api, deny))
	mux.Handle("/", readOnly(o.UI))
	return securityHeaders(http.NewCrossOriginProtection().Handler(mux))
}

// readOnly allows GET and HEAD only (the UI's files).
func readOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Now is what the "Now" page shows: GET /api/machines, and every message of
// GET /api/events.
type Now struct {
	Machines []machines.View `json:"machines"`
	Jobs     *JobsNow        `json:"jobs,omitempty"`
}

func (o AdminOptions) now() Now {
	views := o.Registry.Views()
	return Now{Machines: views, Jobs: o.jobsNow(views)}
}

// login checks {"password": "..."} and sets the session cookie. A wrong
// password waits a second (go-kit session).
func (o AdminOptions) login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, `send {"password": "..."}`)
		return
	}
	if !o.Auth.Login(w, r, body.Password) {
		o.Log.Warn("admin login failed", "remote", r.RemoteAddr)
		writeError(w, http.StatusUnauthorized, "wrong password")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// csp allows only the app's own files; Angular component styles are inline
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
