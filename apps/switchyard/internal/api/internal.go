package api

import (
	"net/http"
	"strings"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/metrics"
	"github.com/telperiontech/telperion/libs/go-kit/health"
)

// NewInternal builds the internal listener: runner-route's status, /metrics
// and /healthz. It has no login, so it is never published.
//
// None of it reads the database: the server is healthy as long as it can take
// reports and answer runner-route, even when its history cannot be written.
// board is nil without jobs.
func NewInternal(reg *machines.Registry, board *jobs.Board, version string) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /healthz", health.Handler(nil))
	mux.Handle("GET /metrics", metrics.Handler(version, reg.Views, board))
	mux.HandleFunc("GET /status/{file}", func(w http.ResponseWriter, r *http.Request) {
		name, isJSON := strings.CutSuffix(r.PathValue("file"), ".json")
		status, ok := reg.Status(name)
		if !isJSON || !ok {
			writeError(w, http.StatusNotFound, "no report from such a machine")
			return
		}
		writeJSON(w, http.StatusOK, status)
	})
	return mux
}
