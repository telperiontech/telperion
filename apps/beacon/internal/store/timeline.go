package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// TimelineEntry is one line of a step's history: a change of the step itself
// (Kind "step": its state, detail, URL or deployment changed), a stage
// transition of the version it works on (Kind "stage", from the events), a
// CI job of that version starting or finishing (Kind "job", at the times the
// CI reports), or the checks of that version on its registry (Kind "check").
type TimelineEntry struct {
	At      time.Time   `json:"at"`
	Kind    string      `json:"kind"`  // step | stage | job | check
	State   string      `json:"state"` // a model.StepState for a step entry, a model.State otherwise
	Stage   model.Stage `json:"stage,omitempty"`
	Target  string      `json:"target,omitempty"`
	Job     string      `json:"job,omitempty"` // the job's name
	Attempt int         `json:"attempt,omitempty"`
	Detail  string      `json:"detail,omitempty"`
	URL     string      `json:"url,omitempty"`
	Ref     string      `json:"ref,omitempty"`
}

// Timeline kinds.
const (
	TimelineStep  = "step"
	TimelineStage = "stage"
	TimelineJob   = "job"
	TimelineCheck = "check"
)

// StepHistory is what a step went through: its timeline, oldest first, and
// the CI jobs of its version (release and re-run steps) as last reported.
type StepHistory struct {
	Entries []TimelineEntry `json:"entries"`
	Jobs    []model.Job     `json:"jobs"`
}

// timelineLimit caps each part of a step's timeline (its own changes, its
// version's transitions): the newest ones are kept.
const timelineLimit = 200

// stepMark is what a step event records; a step is logged when it differs
// from the last one.
type stepMark struct {
	attempt          int
	state            model.StepState
	detail, url, ref string // ref: the deployment the step started
}

func markOf(st model.Step) stepMark {
	return stepMark{attempt: st.Attempt, state: st.State, detail: st.Detail, url: st.URL, ref: st.DeployID}
}

// recordStep logs the step when it differs from its last logged form.
func (s *Store) recordStep(ctx context.Context, run int64, st model.Step) error {
	var last stepMark
	err := s.q.QueryRowContext(ctx,
		"SELECT attempt, state, detail, url, ref FROM step_events WHERE run = ? AND step = ? ORDER BY id DESC LIMIT 1",
		run, st.Key).Scan(&last.attempt, &last.state, &last.detail, &last.url, &last.ref)
	cur := markOf(st)
	switch {
	case err == nil && last == cur:
		return nil
	case err != nil && !errors.Is(err, sql.ErrNoRows):
		return err
	}
	_, err = s.q.ExecContext(ctx,
		"INSERT INTO step_events (run, step, at, attempt, state, detail, url, ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		run, st.Key, s.unix(), cur.attempt, cur.state, cur.detail, cur.url, cur.ref)
	return err
}

// Timeline returns the history of each step of run, by step key: the step's
// own changes merged with the transitions of its version, oldest first. A
// release or re-run sees its version's stages up to the one it waits for
// (deployed only when it waits for that) and its version's CI jobs; a deploy
// sees its target's deployed stage since the run started; an update-deps
// step only itself.
func (s *Store) Timeline(ctx context.Context, run model.Run) (map[string]StepHistory, error) {
	out := make(map[string]StepHistory, len(run.Steps))
	for _, st := range run.Steps {
		own, err := s.stepEntries(ctx, run.ID, st.Key)
		if err != nil {
			return nil, err
		}
		stages, err := s.stageEntries(ctx, run, st)
		if err != nil {
			return nil, err
		}
		jobs := []model.Job{}
		var checks []TimelineEntry
		if (st.Type == model.StepRelease || st.Type == model.StepRerun) && st.Version != "" {
			if jobs, err = s.Jobs(ctx, st.Package, st.Version); err != nil {
				return nil, err
			}
			c, ok, err := s.Check(ctx, st.Package, st.Version)
			if err != nil {
				return nil, err
			}
			if ok {
				checks = checkEntries(c)
			}
		}
		entries := slices.Concat(stages, jobEntries(jobs), checks, own)
		slices.SortStableFunc(entries, func(a, b TimelineEntry) int { return a.At.Compare(b.At) })
		out[st.Key] = StepHistory{Entries: entries, Jobs: jobs}
	}
	return out, nil
}

// checkEntries: the registry checks of a version, from their sum: the first
// that did not find it, the latest while it is still missing (or failed),
// and when it was found.
func checkEntries(c ArtifactCheck) []TimelineEntry {
	base := TimelineEntry{Kind: TimelineCheck, Stage: model.Published}
	checks := func(n int) string {
		if n == 1 {
			return "1 check"
		}
		return fmt.Sprintf("%d checks", n)
	}
	var out []TimelineEntry
	if c.FoundAt.IsZero() || c.FoundAt.After(c.First) {
		e := base
		e.At, e.State, e.Detail = c.First, string(model.Pending), "not on the registry yet"
		out = append(out, e)
	}
	switch {
	case !c.FoundAt.IsZero():
		e := base
		e.At, e.State, e.Detail = c.FoundAt, string(model.OK), "on the registry, after "+checks(c.Count)
		out = append(out, e)
	case c.Problem != "":
		e := base
		e.At, e.State, e.Detail = c.Last, string(model.Failed), "the registry did not answer: "+c.Problem
		out = append(out, e)
	case c.Count > 1:
		e := base
		e.At, e.State, e.Detail = c.Last, string(model.Pending), "still not there after "+checks(c.Count)
		out = append(out, e)
	}
	return out
}

// jobEntries: a job's start and end, at the times the CI reports.
func jobEntries(jobs []model.Job) []TimelineEntry {
	out := []TimelineEntry{}
	for _, j := range jobs {
		base := TimelineEntry{Kind: TimelineJob, Job: j.Name, Attempt: j.Attempt, URL: j.URL, Ref: j.ID}
		if !j.Started.IsZero() {
			e := base
			e.At, e.State, e.Detail = j.Started, string(model.Pending), "started"
			out = append(out, e)
		}
		if j.Done() && !j.Completed.IsZero() {
			e := base
			e.At, e.State, e.Detail = j.Completed, string(j.State()), j.Conclusion
			out = append(out, e)
		}
	}
	return out
}

func (s *Store) stepEntries(ctx context.Context, run int64, step string) ([]TimelineEntry, error) {
	rows, err := s.q.QueryContext(ctx,
		`SELECT at, attempt, state, detail, url, ref FROM (
			SELECT * FROM step_events WHERE run = ? AND step = ? ORDER BY id DESC LIMIT ?
		) ORDER BY id`, run, step, timelineLimit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TimelineEntry{}
	for rows.Next() {
		e := TimelineEntry{Kind: TimelineStep}
		var at int64
		if err := rows.Scan(&at, &e.Attempt, &e.State, &e.Detail, &e.URL, &e.Ref); err != nil {
			return nil, err
		}
		e.At = time.Unix(at, 0)
		out = append(out, e)
	}
	return out, rows.Err()
}

func (s *Store) stageEntries(ctx context.Context, run model.Run, st model.Step) ([]TimelineEntry, error) {
	if st.Version == "" {
		return nil, nil
	}
	var where string
	var args []any
	switch st.Type {
	case model.StepRelease, model.StepRerun:
		stages := []any{model.Tagged, model.Built, model.Published}
		if st.Until == model.Deployed {
			stages = append(stages, model.Deployed)
		}
		where = "package = ? AND version = ? AND stage IN (?" + strings.Repeat(", ?", len(stages)-1) + ")"
		args = append([]any{st.Package, st.Version}, stages...)
	case model.StepDeploy:
		where = "package = ? AND version = ? AND stage = ? AND target = ? AND at >= ?"
		args = []any{st.Package, st.Version, model.Deployed, st.Target, run.Created.Unix()}
	default:
		return nil, nil
	}
	rows, err := s.q.QueryContext(ctx,
		"SELECT "+eventColumns+" FROM (SELECT * FROM events WHERE "+where+" ORDER BY id DESC LIMIT ?) ORDER BY id",
		append(args, timelineLimit)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TimelineEntry{}
	for rows.Next() {
		e, err := scanEvent(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, TimelineEntry{
			At: e.At, Kind: TimelineStage, State: string(e.State), Stage: e.Stage, Target: e.Target,
			Detail: e.Detail, URL: e.URL, Ref: e.Ref,
		})
	}
	return out, rows.Err()
}
