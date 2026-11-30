package api

import (
	"errors"
	"math"
	"net/http"
	"strconv"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
	"github.com/telperiontech/telperion/libs/go-kit/ratelimit"
)

// The automation API's rate limit per token: 60 requests a minute after a
// burst of 20; a start costs 10.
const (
	tokenRate  = 1.0
	tokenBurst = 20.0
	startCost  = 10.0
)

// NewAutomation builds the automation API, /api/v1 on the ingest listener:
// scripts and AI sessions call it with an API token (internal/token), limited
// by the token's scopes, its limits and a rate limit. Its read and control
// handlers are the admin API's, so both answer the same JSON; v1 only adds
// fields. Errors are {"error", "code"}. See design/automation.md.
func NewAutomation(o Options) http.Handler {
	return o.Tokens.Guard("api", server{Options: o}.denyToken).Require(AutomationRoutes(o))
}

// AutomationRoutes are the /api/v1 routes without the token guard, for a
// guard of another interface (the MCP server calls them in-process): the
// request's context must carry the token caller (token.From) and its audit
// actor.
func AutomationRoutes(o Options) http.Handler {
	limits := o.Limits
	if limits == nil {
		limits = TokenLimiter()
	}
	s := server{Options: o, limits: limits}
	read := func(h http.HandlerFunc) http.Handler { return s.route(access.Read, 1, h) }
	logs := func(h http.HandlerFunc) http.Handler { return s.route(access.Logs, 1, h) }
	control := func(h http.HandlerFunc) http.Handler { return s.route(access.Control, 1, s.runControl(h)) }
	recipes := func(h http.HandlerFunc) http.Handler { return s.route(access.Recipes, 1, s.recipeWrite(h)) }

	mux := http.NewServeMux()
	mux.Handle("GET /api/v1/whoami", s.route("", 1, s.whoami))
	mux.Handle("GET /api/v1/overview", read(s.overview))
	mux.Handle("GET /api/v1/status", read(s.status))
	mux.Handle("GET /api/v1/packages/{name}", read(s.pkg))
	mux.Handle("GET /api/v1/packages/{name}/events", read(s.packageEvents))
	mux.Handle("GET /api/v1/packages/{name}/changelog", read(s.changelog))
	mux.Handle("GET /api/v1/packages/{name}/changelog.md", read(s.changelogMarkdown))
	mux.Handle("GET /api/v1/recipes", read(s.recipes))
	mux.Handle("PUT /api/v1/recipes/{name}", recipes(s.saveRecipe))
	mux.Handle("DELETE /api/v1/recipes/{name}", recipes(s.deleteRecipe))
	mux.Handle("POST /api/v1/preview", s.route(access.Start, 1, s.previewForToken))
	mux.Handle("POST /api/v1/runs", s.route(access.Start, startCost, s.startForToken))
	mux.Handle("GET /api/v1/runs", read(s.runs))
	mux.Handle("GET /api/v1/runs/{id}", read(s.run))
	mux.Handle("GET /api/v1/runs/{id}/timeline", read(s.timeline))
	mux.Handle("POST /api/v1/runs/{id}/cancel", control(s.cancel))
	mux.Handle("POST /api/v1/runs/{id}/resume", control(s.resume))
	mux.Handle("GET /api/v1/runs/{id}/steps/{key}/logs/jobs/{job}", logs(s.jobLog))
	mux.Handle("GET /api/v1/runs/{id}/steps/{key}/logs/deploy", logs(s.deployLog))
	mux.HandleFunc("/api/v1/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "no such endpoint")
	})
	return mux
}

// TokenLimiter is the rate limit per token: 60 requests a minute after a
// burst of 20. One limiter serves /api/v1 and /mcp, so a token has one budget.
func TokenLimiter() *ratelimit.Limiter {
	return &ratelimit.Limiter{Rate: tokenRate, Burst: tokenBurst}
}

// whoami answers with the caller: its name, kind, scopes, limits and expiry.
// Any valid token may ask.
func (s server) whoami(w http.ResponseWriter, r *http.Request) {
	c, _ := token.From(r.Context())
	writeJSON(w, http.StatusOK, c)
}

// route serves a handler to callers whose policy grants scope ("" for any
// token) and who are within their rate limit, taking cost from it.
func (s server) route(scope access.Scope, cost float64, next http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, ok := token.From(r.Context())
		if !ok || (scope != "" && !c.Policy.Has(scope)) {
			writeError(w, http.StatusForbidden, "this token lacks the "+string(scope)+" scope")
			return
		}
		if ok, wait := s.limits.Allow(c.Kind+":"+c.Name, cost); !ok {
			w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
			writeError(w, http.StatusTooManyRequests, "too many requests from this token; retry later")
			return
		}
		next(w, r)
	})
}

func (s server) denyToken(w http.ResponseWriter, _ *http.Request, err error) {
	if errors.Is(err, apitoken.ErrUnknown) {
		writeError(w, http.StatusUnauthorized, "send a valid token: Authorization: Bearer bcn_...")
		return
	}
	s.Log.Error("token lookup failed", "err", err)
	writeError(w, http.StatusInternalServerError, "internal error")
}
