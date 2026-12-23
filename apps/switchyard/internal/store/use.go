package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"maps"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

// MachineTime is how a machine spent a period. A time that no state covers,
// because the server did not run, is in none of the sums.
type MachineTime struct {
	// Since is the start of the machine's oldest state, also when that is
	// before the period; zero when it has none.
	Since time.Time
	// Known and Online are seconds: with any state, and with an online one.
	Known, Online int64
	// Busy and Slots are slot-seconds while online: the busy slots, and all.
	Busy, Slots int64
}

// MachineTimes sums up the machine states between from and to, by machine.
// States that cross an end count with their part inside. The states this
// process is still extending last until to: they are written once a minute.
func (s *Store) MachineTimes(ctx context.Context, from, to time.Time) (map[string]MachineTime, error) {
	s.open.mu.Lock()
	open, err := json.Marshal(append([]int64{}, slices.Collect(maps.Values(s.open.ids))...))
	s.open.mu.Unlock()
	if err != nil {
		return nil, err
	}
	type row struct {
		machine string
		time    MachineTime
	}
	rows, err := query(ctx, s.db, func(rows *sql.Rows) (r row, err error) {
		var since int64
		err = rows.Scan(&r.machine, &since, &r.time.Known, &r.time.Online, &r.time.Busy, &r.time.Slots)
		r.time.Since = fromUnix(since)
		return r, err
	}, `WITH
		inside AS (
			SELECT machine, online, busy, capacity,
				min(iif(id IN (SELECT value FROM json_each(?1)), ?3, until), ?3) - max(since, ?2) AS seconds
			FROM machine_states
			WHERE since < ?3 AND (until > ?2 OR id IN (SELECT value FROM json_each(?1)))
		),
		sums AS (
			SELECT machine, sum(seconds) AS known, sum(seconds * online) AS online,
				sum(seconds * online * busy) AS busy, sum(seconds * online * capacity) AS slots
			FROM inside WHERE seconds > 0 GROUP BY machine
		),
		firsts AS (SELECT machine, min(since) AS since FROM machine_states GROUP BY machine)
		SELECT machine, since, coalesce(known, 0), coalesce(online, 0), coalesce(busy, 0), coalesce(slots, 0)
		FROM firsts LEFT JOIN sums USING (machine)`, string(open), from.Unix(), to.Unix())
	if err != nil {
		return nil, err
	}
	times := map[string]MachineTime{}
	for _, r := range rows {
		times[r.machine] = r.time
	}
	return times, nil
}

// EndedJob is what the numbers need of a finished job.
type EndedJob struct {
	match.Job
	RepoID     int64
	Conclusion string
	Created    time.Time
	Started    time.Time // zero when no runner took it
	Completed  time.Time
}

// EachEnded calls do for every job that ended at from or later, one at a time:
// a busy month never is in memory as a whole. do must not use the store, whose
// only connection is taken meanwhile.
func (s *Store) EachEnded(ctx context.Context, from time.Time, do func(EndedJob)) error {
	rows, err := s.db.QueryContext(ctx, `SELECT labels, runner, runner_group, repo_id, conclusion, created, started, completed
		FROM jobs WHERE status = 'completed' AND completed >= ?`, from.Unix())
	if err != nil {
		return err
	}
	defer rows.Close()
	parsed := map[string][]string{} // few distinct ones
	for rows.Next() {
		j := EndedJob{Job: match.Job{Ended: true}}
		var labels string
		var created, started, completed int64
		if err := rows.Scan(&labels, &j.Runner, &j.Group, &j.RepoID, &j.Conclusion, &created, &started, &completed); err != nil {
			return err
		}
		if _, known := parsed[labels]; !known {
			if parsed[labels], err = parseLabels(labels); err != nil {
				return err
			}
		}
		j.Labels = parsed[labels]
		j.Created, j.Started, j.Completed = fromUnix(created), fromUnix(started), fromUnix(completed)
		do(j)
	}
	return rows.Err()
}
