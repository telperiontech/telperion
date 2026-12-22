package store

import (
	"context"
	"database/sql"
	"strings"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

// HistoryQuery selects finished jobs.
type HistoryQuery struct {
	Repo        string   // owner/name; "" for every repo
	Conclusions []string // empty for every one
	// Place says which jobs to take by where they ran. It is asked once per
	// distinct set of labels, not per job.
	Place func(match.Job) bool

	Limit, Offset int
}

// History returns the selected jobs, the last finished first, and how many
// there are in all.
func (s *Store) History(ctx context.Context, q HistoryQuery) (page []jobs.Job, total int, err error) {
	where, args := "WHERE status = 'completed'", []any(nil)
	if q.Repo != "" {
		where, args = where+" AND repo_id IN (SELECT id FROM repos WHERE name = ?)", append(args, q.Repo)
	}
	if len(q.Conclusions) > 0 {
		where += " AND conclusion IN (?" + strings.Repeat(", ?", len(q.Conclusions)-1) + ")"
		for _, c := range q.Conclusions {
			args = append(args, c)
		}
	}
	places, err := s.placed(ctx, q.Place)
	if err != nil {
		return nil, 0, err
	}
	where, args = where+places.clause, append(args, places.args...)
	if err := s.db.QueryRowContext(ctx, "SELECT count(*) FROM jobs "+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	page, err = query(ctx, s.db, scanJob, "SELECT "+jobColumns+jobTables+where+" ORDER BY completed DESC, jobs.id DESC LIMIT ? OFFSET ?",
		append(args, q.Limit, q.Offset)...)
	return page, total, err
}

// condition is a part of a WHERE clause.
type condition struct {
	clause string
	args   []any
}

// placed is the condition for the jobs whose place is wanted. The place is not
// in the database, but it depends only on the labels, the runner's group and
// whether there was a runner, and those have few distinct combinations.
func (s *Store) placed(ctx context.Context, wanted func(match.Job) bool) (condition, error) {
	type kind struct {
		labels, group string
		ran           bool
	}
	kinds, err := query(ctx, s.db, func(rows *sql.Rows) (k kind, err error) { return k, rows.Scan(&k.labels, &k.group, &k.ran) },
		"SELECT DISTINCT labels, runner_group, runner <> '' FROM jobs WHERE status = 'completed'")
	if err != nil {
		return condition{}, err
	}
	var in condition
	var values []string
	for _, k := range kinds {
		j := match.Job{Group: k.group, Ended: true}
		if j.Labels, err = parseLabels(k.labels); err != nil {
			return condition{}, err
		}
		if k.ran {
			j.Runner = "a runner"
		}
		if wanted(j) {
			values, in.args = append(values, "(?, ?, ?)"), append(in.args, k.labels, k.group, k.ran)
		}
	}
	switch len(values) {
	case len(kinds):
		return condition{}, nil
	case 0:
		return condition{clause: " AND false"}, nil
	}
	in.clause = " AND (labels, runner_group, runner <> '') IN (VALUES " + strings.Join(values, ", ") + ")"
	return in, nil
}
