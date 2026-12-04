package api

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
)

// automationStart is POST /api/v1/runs: an action, recipe or ad-hoc plan, and
// optionally the fingerprint of a preview someone saw.
type automationStart struct {
	plan.Request
	// Expect: the run starts only while its preview is still this one (409
	// with the current preview otherwise), so what a person agreed to is what
	// starts.
	Expect string `json:"expect,omitempty"`
}

// automationPreview is a preview with what the caller's policy refuses of
// it; a start of it is refused while Refusals is not empty.
type automationPreview struct {
	plan.Preview
	Refusals []string `json:"refusals"`
}

// errRefused: the policy does not allow the run.
type errRefused struct{ reasons []string }

func (e errRefused) Error() string {
	return "the token may not start this: " + strings.Join(e.reasons, "; ")
}

// maxIdempotencyKey is the longest Idempotency-Key header accepted.
const maxIdempotencyKey = 200

// previewForToken answers what an action, recipe or plan would do, and in
// "refusals" what of it the token may not start. The body is the admin API's
// preview request: {"kind", "package", "bump" or "version", "target"},
// {"recipe": name} or {"plan": {...}}. Nothing is written.
func (s server) previewForToken(w http.ResponseWriter, r *http.Request) {
	var req plan.Request
	if !readJSON(w, r, &req) {
		return
	}
	p, err := s.Plans.Preview(r.Context(), req)
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	c, _ := token.From(r.Context())
	writeJSON(w, http.StatusOK, automationPreview{Preview: p, Refusals: refusals(c.Policy, p)})
}

// startForToken starts a run in one call: the server previews it, checks the
// token's policy against that preview and starts it, with no confirmation
// step. With an Idempotency-Key header, a retry answers the run the first
// call started (200) instead of starting another. The body is the preview
// request with an optional "expect": the fingerprint of a preview seen
// before; when the preview is no longer that one, nothing starts (409).
// Refused steps answer 403 with "refusals", errors 422.
func (s server) startForToken(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 64<<10))
	if err != nil {
		writeError(w, http.StatusBadRequest, "cannot read the body")
		return
	}
	var req automationStart
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "send an action, recipe or plan as JSON: "+err.Error())
		return
	}
	c, _ := token.From(r.Context())
	ctx := r.Context()

	key := r.Header.Get("Idempotency-Key")
	if len(key) > maxIdempotencyKey {
		writeError(w, http.StatusBadRequest, "Idempotency-Key is too long")
		return
	}
	if key != "" {
		hash := sha256.Sum256(body)
		run, err := s.Store.ReserveKey(ctx, c.Name, key, hash[:])
		switch {
		case errors.Is(err, store.ErrKeyInFlight):
			writeError(w, http.StatusConflict, err.Error())
			return
		case errors.Is(err, store.ErrKeyReused):
			writeError(w, http.StatusUnprocessableEntity, err.Error())
			return
		case err != nil:
			s.respond(w, nil, err)
			return
		case run > 0:
			writeJSON(w, http.StatusOK, map[string]any{"run": run, "replayed": true})
			return
		}
	}

	id, p, err := s.Plans.StartWith(ctx, req.Request, func(p plan.Preview) (plan.Confirm, error) {
		if reasons := refusals(c.Policy, p); len(reasons) > 0 {
			return plan.Confirm{}, errRefused{reasons}
		}
		if req.Expect != "" && req.Expect != p.Fingerprint {
			return plan.Confirm{}, plan.ErrMoved
		}
		return plan.Confirm{Fingerprint: p.Fingerprint, Major: p.Major}, nil
	}, s.Runner.Kick)
	if key != "" {
		if err != nil {
			_ = s.Store.ReleaseKey(ctx, c.Name, key)
		} else if kerr := s.Store.KeepKey(ctx, c.Name, key, id); kerr != nil {
			s.Log.Error("idempotency key not kept", "err", kerr, "run", id)
		}
	}

	var refused errRefused
	switch {
	case errors.As(err, &refused):
		_ = s.Store.Audit(ctx, "run.refused", p.Title, strings.Join(refused.reasons, "; "))
		writeJSON(w, http.StatusForbidden, map[string]any{
			"error": err.Error(), "code": errorCode(http.StatusForbidden), "refusals": refused.reasons, "preview": p,
		})
	case errors.Is(err, plan.ErrMoved):
		writeJSON(w, http.StatusConflict, map[string]any{"error": err.Error(), "code": errorCode(http.StatusConflict), "preview": p})
	case errors.Is(err, plan.ErrInvalid):
		writeJSON(w, http.StatusUnprocessableEntity, map[string]any{"error": err.Error(), "code": errorCode(http.StatusUnprocessableEntity), "preview": p})
	case err != nil:
		s.respond(w, nil, err)
	default:
		writeJSON(w, http.StatusCreated, map[string]any{"run": id, "preview": p})
	}
}

// runControl serves a run's cancel or resume only when the token's policy
// reaches every step of the run, as it would to start it.
func (s server) runControl(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, _ := token.From(r.Context())
		run, err := s.Store.Run(r.Context(), pathID(r))
		if errors.Is(err, store.ErrNoRun) {
			writeError(w, http.StatusNotFound, "not found")
			return
		}
		if err != nil {
			s.respond(w, nil, err)
			return
		}
		steps := make([]access.Step, len(run.Steps))
		for i, st := range run.Steps {
			steps[i] = access.Step{Type: st.Type, Package: st.Package, Target: st.Target}
		}
		if reasons := c.Policy.Refusals(run.Recipe, steps); len(reasons) > 0 {
			writeError(w, http.StatusForbidden, "the token does not reach this run: "+strings.Join(reasons, "; "))
			return
		}
		next(w, r)
	}
}

// recipeWrite serves saving or deleting a recipe only when the token's recipe
// limit (if any) names it.
func (s server) recipeWrite(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, _ := token.From(r.Context())
		if name := r.PathValue("name"); len(c.Policy.Recipes) > 0 && !slices.Contains(c.Policy.Recipes, name) {
			writeError(w, http.StatusForbidden, "the token may not change recipe "+name)
			return
		}
		next(w, r)
	}
}

// refusals is what the policy does not allow of a preview's steps.
func refusals(p access.Policy, pv plan.Preview) []string {
	steps := make([]access.Step, len(pv.Steps))
	for i, st := range pv.Steps {
		steps[i] = access.Step{Type: st.Type, Package: st.Package, Target: st.Target, Major: st.Major}
	}
	out := p.Refusals(pv.Recipe, steps)
	if out == nil {
		out = []string{}
	}
	return out
}

// pathID reads the {id} of the path; -1 (no run) when it is not a number.
func pathID(r *http.Request) int64 {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		return -1
	}
	return id
}
