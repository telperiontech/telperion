package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

// Runner is the plan runner as the API uses it.
type Runner interface {
	Kick()
	Cancel(ctx context.Context, run int64) error
	Resume(ctx context.Context, run int64) error
}

// startBody is POST /api/actions: the action, recipe or plan, and what the
// user confirmed on its preview.
type startBody struct {
	plan.Request
	Confirm plan.Confirm `json:"confirm"`
}

// preview answers what an action, recipe or plan would do; nothing is
// written.
func (s server) preview(w http.ResponseWriter, r *http.Request) {
	var req plan.Request
	if !readJSON(w, r, &req) {
		return
	}
	p, err := s.Plans.Preview(r.Context(), req)
	s.respond(w, p, err)
}

// start starts an action whose preview the user confirmed. When the state
// moved since the preview (409), it has errors (422) or a major version needs
// its own tick (428), the answer carries the current preview.
func (s server) start(w http.ResponseWriter, r *http.Request) {
	var body startBody
	if !readJSON(w, r, &body) {
		return
	}
	ctx := audit.WithActor(r.Context(), actor(r))
	id, p, err := s.Plans.Start(ctx, body.Request, body.Confirm, s.Runner.Kick)
	code := map[error]int{plan.ErrMoved: http.StatusConflict, plan.ErrInvalid: http.StatusUnprocessableEntity,
		plan.ErrConfirm: http.StatusPreconditionRequired}
	for e, c := range code {
		if errors.Is(err, e) {
			writeJSON(w, c, map[string]any{"error": err.Error(), "code": errorCode(c), "preview": p})
			return
		}
	}
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]int64{"run": id})
}

// runs answers the plan runs, newest first, page by page.
func (s server) runs(w http.ResponseWriter, r *http.Request) {
	before, limit := paging(r)
	runs, err := s.Store.ListRuns(r.Context(), before, limit)
	s.respond(w, runs, err)
}

// run answers a run with its steps. With ?wait=60s it answers at once when
// the run has ended, otherwise when it changes (with &until=end: when it ends)
// or when the wait is over.
func (s server) run(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	wait, ok := waitParam(r)
	if !ok {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("wait is a duration up to %s, e.g. 60s", maxWait))
		return
	}
	until, ok := waitUntil[r.URL.Query().Get("until")]
	if !ok {
		writeError(w, http.StatusBadRequest, "until is change (the default) or end")
		return
	}
	if wait > 0 {
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(wait + 10*time.Second))
	}
	run, err := s.waitRun(r.Context(), id, wait, until)
	if errors.Is(err, store.ErrNoRun) {
		err = ErrNotFound
	}
	s.respond(w, run, err)
}

// maxWait is the longest ?wait a run read may ask for.
const maxWait = 120 * time.Second

// waitUntil is what a changed run must be for a wait to answer, by ?until.
var waitUntil = map[string]func(model.Run) bool{
	"":       anyChange,
	"change": anyChange,
	"end":    hasEnded,
}

func anyChange(model.Run) bool { return true }

func hasEnded(r model.Run) bool { return r.State != model.RunRunning }

// waitParam reads ?wait: 0 when absent, false when it is not a duration in
// (0, maxWait].
func waitParam(r *http.Request) (time.Duration, bool) {
	v := r.URL.Query().Get("wait")
	if v == "" {
		return 0, true
	}
	d, err := time.ParseDuration(v)
	return d, err == nil && d > 0 && d <= maxWait
}

// waitRun reads a run; with wait > 0 and the run still running, it reads it
// again whenever a notice names the run, until that satisfies until or the wait
// is over. It subscribes before the
// first read, so a change between the read and the wait is not missed.
func (s server) waitRun(ctx context.Context, id int64, wait time.Duration, until func(model.Run) bool) (model.Run, error) {
	notices, unsubscribe := s.Broker.Subscribe()
	defer unsubscribe()
	run, err := s.Store.Run(ctx, id)
	if err != nil || wait <= 0 || hasEnded(run) {
		return run, err
	}
	timeout := time.NewTimer(wait)
	defer timeout.Stop()
	for {
		select {
		case <-ctx.Done():
			return run, ctx.Err()
		case <-timeout.C:
			return run, nil
		case n := <-notices:
			if !slices.Contains(n.Runs, id) {
				continue
			}
			if run, err = s.Store.Run(ctx, id); err != nil || until(run) {
				return run, err
			}
		}
	}
}

// timeline is the history of each step of a run, by step key: the step's own
// changes and its version's stage transitions, oldest first.
func (s server) timeline(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	run, err := s.Store.Run(r.Context(), id)
	if errors.Is(err, store.ErrNoRun) {
		s.respond(w, nil, ErrNotFound)
		return
	}
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	entries, err := s.Store.Timeline(r.Context(), run)
	s.respond(w, entries, err)
}

// cancel stops a run; what it started (a CI run, a deploy) goes on.
func (s server) cancel(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	switch err := s.Runner.Cancel(audit.WithActor(r.Context(), actor(r)), id); {
	case errors.Is(err, store.ErrNoRun):
		writeError(w, http.StatusNotFound, "not found")
	case err != nil:
		writeError(w, http.StatusConflict, err.Error())
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

// actor is who acts: an API token (its guard put the actor, "api" or "mcp",
// in the context), or the admin through the UI (session, "ui") or its API
// with HTTP Basic ("admin-api").
func actor(r *http.Request) audit.Actor {
	if _, ok := token.From(r.Context()); ok {
		return audit.From(r.Context())
	}
	src := "ui"
	if _, _, basic := r.BasicAuth(); basic {
		src = "admin-api"
	}
	return audit.Actor{Source: src, Who: "admin@" + r.RemoteAddr}
}

func readJSON(w http.ResponseWriter, r *http.Request, out any) bool {
	dec := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(out); err != nil {
		writeError(w, http.StatusBadRequest, "bad JSON: "+err.Error())
		return false
	}
	return true
}
