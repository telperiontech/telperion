// Package agent is the program on each machine: every 15 s it reads the
// machine's power and free job slots and posts them to the server.
package agent

import (
	"context"
	"log/slog"
	"math/rand/v2"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// Agent reports one machine.
type Agent struct {
	Power    func(context.Context) (machines.Power, error)
	Capacity CapacitySource
	Send     func(context.Context, machines.Report) error
	// Keep, if set, also keeps every report on the machine (StatusFile.Write).
	Keep    func(at time.Time, rep machines.Report) error
	Groups  Groups // what the machine offers; none: it does not say
	Version string
	Log     *slog.Logger
	// Every is the time between two reports; default ReportEvery.
	Every time.Duration

	problems map[string]string // the last error of each part, to log changes only
}

// ReportEvery is the time between two reports.
const ReportEvery = 15 * time.Second

// firstRetry is the wait after the first failed report; it doubles with every
// further one, up to the normal interval. So a server that comes back has
// every machine again within one interval.
const firstRetry = time.Second

// Measure reads the machine. What cannot be read is reported so that no job is
// routed here: unknown power, 0 of 0 slots.
func (a *Agent) Measure(ctx context.Context) machines.Report {
	power, err := a.Power(ctx)
	a.note("power", err)
	if err != nil {
		power = machines.Unknown
	}
	slots, err := a.Capacity.Slots(ctx)
	a.note("capacity", err)
	if err != nil {
		slots = Slots{}
	}
	groups, err := a.Groups.now(slots.Sets)
	a.note("scale sets", err)
	return machines.Report{Power: power, Busy: slots.Busy, Capacity: slots.Capacity, Version: a.Version, Groups: groups}
}

// Run reports until ctx ends. A failed report is not repeated but measured
// again, so what arrives is always current.
func (a *Agent) Run(ctx context.Context) {
	failures := 0
	for {
		rep := a.Measure(ctx)
		if a.Keep != nil {
			a.note("status file", a.Keep(time.Now(), rep)) // before Send: it may take long to fail
		}
		err := a.Send(ctx, rep)
		if ctx.Err() != nil {
			return
		}
		a.note("report", err)
		if err != nil {
			failures++
		} else {
			failures = 0
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(a.wait(failures)):
		}
	}
}

// wait is the time until the next report after a number of failures in a row.
func (a *Agent) wait(failures int) time.Duration {
	every := a.Every
	if every == 0 {
		every = ReportEvery
	}
	if failures == 0 {
		return every
	}
	d := min(every, firstRetry<<min(failures-1, 10))
	return d - rand.N(d/4+1) // machines that lost the server together do not return together
}

// note logs a part's problem when it begins, changes or ends, not every 15 s.
func (a *Agent) note(part string, err error) {
	now := ""
	if err != nil {
		now = err.Error()
	}
	before := a.problems[part]
	if now == before {
		return
	}
	if a.problems == nil {
		a.problems = map[string]string{}
	}
	a.problems[part] = now
	if now == "" {
		a.Log.Info(part + " works again")
		return
	}
	a.Log.Warn(part+" failed", "err", now)
}
