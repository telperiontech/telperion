// Package mcp serves Beacon's MCP server, /mcp on the ingest listener: AI
// sessions (Claude Code and other MCP clients) call its tools with an API
// token. It is streamable HTTP, stateless and answered with JSON, built on
// the official Go SDK.
//
// The tools call the automation API's routes in-process (api.AutomationRoutes)
// with the caller in the context, so scopes, the token's limits, the rate
// limit, idempotency and the audit log are the API's; the tools only turn its
// JSON into text written for a model. See design/automation.md.
package mcp

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
)

// Options configure the MCP server.
type Options struct {
	// API is the automation API without its guard (api.AutomationRoutes).
	API     http.Handler
	Tokens  token.Service
	Version string
	Log     *slog.Logger
}

// maxWait is the longest a tool may wait for a run to change; the MCP
// clients' own request timeout is about a minute.
const maxWait = 50 * time.Second

// instructions tell the model what Beacon is and how to start runs.
const instructions = `Beacon tracks the release chain of packages (tagged → built → published → deployed per target) and runs releases, deploys and recipes.
Read with overview, package, runs and run. To start anything: call preview, show the person what it would do, and only after they agree call start with the preview's fingerprint as expect. Then follow it as start's answer says: in the background with the beacon CLI, or with run (wait, until: end). Read step_log on a failure.`

// New builds the MCP handler: the token guard (audit source "mcp"), then a
// server per request that lists only the tools the token's scopes allow.
func New(o Options) http.Handler {
	cache := sdk.NewSchemaCache()
	c := client{api: o.API}
	h := sdk.NewStreamableHTTPHandler(func(r *http.Request) *sdk.Server {
		caller, _ := token.From(r.Context())
		s := sdk.NewServer(
			&sdk.Implementation{Name: "beacon", Title: "Beacon", Version: o.Version},
			&sdk.ServerOptions{Instructions: instructions, SchemaCache: cache, Logger: o.Log},
		)
		for _, t := range tools {
			if t.allowed(caller.Policy) {
				t.add(s, c)
			}
		}
		return s
	}, &sdk.StreamableHTTPOptions{
		Stateless:    true,
		JSONResponse: true,
		Logger:       o.Log,
		// The bearer token is what protects /mcp: a page a DNS rebinding
		// points at Beacon has no token. Behind a proxy on the same host the
		// Host header is the public name, which this check would refuse.
		DisableLocalhostProtection: true,
	})
	waiting := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// the run tool may wait up to maxWait, past the listener's write timeout
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(maxWait + 20*time.Second))
		h.ServeHTTP(w, r)
	})
	return o.Tokens.Guard("mcp", deny(o.Log)).Require(waiting)
}

func deny(log *slog.Logger) func(http.ResponseWriter, *http.Request, error) {
	return func(w http.ResponseWriter, _ *http.Request, err error) {
		if errors.Is(err, apitoken.ErrUnknown) {
			w.Header().Set("WWW-Authenticate", `Bearer realm="beacon"`)
			http.Error(w, "send a valid token: Authorization: Bearer bcn_...", http.StatusUnauthorized)
			return
		}
		log.Error("token lookup failed", "err", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
	}
}
