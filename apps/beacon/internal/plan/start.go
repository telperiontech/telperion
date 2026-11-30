package plan

import (
	"context"
	"fmt"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/audit"
)

// Confirm is what the user agreed to on the preview.
type Confirm struct {
	Fingerprint string `json:"fingerprint"`
	Major       bool   `json:"major"` // the separate tick for the major version changes
	// Notes are the release notes as the user left them in the preview, by
	// step key; the ones they changed are released as they are.
	Notes map[string]string `json:"notes,omitempty"`
}

// Start computes the preview again and, if it is what the user confirmed,
// stores the run; the runner takes it from there. On ErrInvalid, ErrMoved and
// ErrConfirm the returned preview is the current one.
func (e Env) Start(ctx context.Context, req Request, c Confirm, kick func()) (int64, Preview, error) {
	return e.StartWith(ctx, req, func(p Preview) (Confirm, error) {
		switch {
		case p.Fingerprint != c.Fingerprint:
			return c, ErrMoved
		case p.Major && !c.Major:
			return c, ErrConfirm
		}
		return c, nil
	}, kick)
}

// StartWith computes the preview once and asks decide for the confirmation to
// start it with; an error from decide stops it, with the preview. A caller
// that is not a person at a preview (an API token) decides by its policy,
// against the same preview that starts.
func (e Env) StartWith(ctx context.Context, req Request, decide func(Preview) (Confirm, error), kick func()) (int64, Preview, error) {
	p, err := e.Preview(ctx, req)
	switch {
	case err != nil:
		return 0, Preview{}, err
	case len(p.Errors) > 0:
		return 0, p, ErrInvalid
	}
	c, err := decide(p)
	if err != nil {
		return 0, p, err
	}
	a := audit.From(ctx)
	run := model.Run{Title: p.Title, Source: a.Source, Actor: a.Who, Recipe: p.Recipe, FailFast: p.FailFast}
	if !req.action() {
		run.Plan = p.Plan
	}
	pkgs := make([]string, 0, len(p.Steps))
	for _, s := range p.Steps {
		st := s.Step
		if st.Type == model.StepRelease {
			st.Commit = "" // read again when the step fires, under the repo lock
			st.Notes = editedNotes(s, c.Notes)
		}
		run.Steps = append(run.Steps, st)
		pkgs = append(pkgs, st.Package)
	}
	var id int64
	err = e.Store.WithTx(ctx, func(tx *store.Store) error {
		var err error
		if id, err = tx.CreateRun(ctx, run); err != nil {
			return err
		}
		return tx.Audit(ctx, "plan.start", fmt.Sprintf("run %d", id), p.Title)
	})
	if err != nil {
		return 0, p, err
	}
	e.wake(pkgs...)
	e.publish(observe.Notice{Packages: pkgs, Runs: []int64{id}})
	if kick != nil {
		kick()
	}
	return id, p, nil
}
