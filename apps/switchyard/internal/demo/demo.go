// Package demo makes up machines and jobs for the demo mode: for UI work, screenshots
// and a first look, without a config or an agent.
package demo

import (
	"context"
	"log/slog"
	"maps"
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// Names are the demo's machines, one for each thing a card can show.
func Names() []string { return []string{"desktop", "laptop", "build-box", "attic", "old-mini"} }

// scripts are what the reporting machines go through, one step every Step.
// old-mini has none: it is offline.
var scripts = map[string][]machines.Report{
	"desktop": {
		{Power: machines.AC, Busy: 3, Capacity: 8}, {Power: machines.AC, Busy: 4, Capacity: 8},
		{Power: machines.AC, Busy: 5, Capacity: 8}, {Power: machines.AC, Busy: 5, Capacity: 8},
		{Power: machines.AC, Busy: 2, Capacity: 8}, {Power: machines.AC, Busy: 1, Capacity: 8},
	},
	"laptop": {
		{Power: machines.Battery, Busy: 0, Capacity: 4}, {Power: machines.Battery, Busy: 0, Capacity: 4},
		{Power: machines.AC, Busy: 0, Capacity: 4}, {Power: machines.AC, Busy: 1, Capacity: 4},
	},
	"build-box": {{Power: machines.AC, Busy: 4, Capacity: 4}}, // full
	"attic":     {{Power: machines.AC}},                       // its autoscaler does not answer
}

// groups are what the machines offer. attic also reports a label that is not
// its own, and laptop is not connected to GitHub for one of the owners.
var groups = map[string][]machines.Group{
	"desktop": {
		group("linux", "desktop-box", 8, "linux", "amd64"),
		group("android", "desktop-box-android", 4, "linux", "amd64", "android"),
	},
	"laptop": {
		group("linux", "laptop-box", 4, "linux", "arm64"),
		group("macos", "laptop-box-macos", 2, "macos", "arm64", "xcode", "xcode-26"),
	},
	"build-box": {group("linux", "build-box", 0, "linux", "amd64")},
	"attic":     {group("linux", "attic", 2, "linux", "amd64"), group("windows", "windows-box", 1, "windows", "amd64")},
	"old-mini":  {group("macos", "old-mini", 2, "macos", "amd64", "xcode", "xcode-16")},
}

func group(name, label string, limit int, offers ...string) machines.Group {
	return machines.Group{Name: name, Label: label, Limit: limit, Offers: offers,
		Serves: []machines.Served{{Scope: "acme", Ready: true}, {Scope: "alice/website", Ready: true}}}
}

// Last are the reports from before the start: that of the offline machine.
func Last(now time.Time) map[string]machines.Last {
	return map[string]machines.Last{"old-mini": {
		Report: machines.Report{Power: machines.AC, Capacity: 2, Groups: groups["old-mini"]}, Received: now.Add(-3 * time.Hour),
	}}
}

// now are a machine's groups while its jobs run.
func now(name string, rep machines.Report, running []jobs.Placed) []machines.Group {
	out := slices.Clone(groups[name])
	for i := range out {
		out[i].Serves = slices.Clone(out[i].Serves)
		for s := range out[i].Serves {
			out[i].Serves[s].Ready = rep.Capacity > 0 && (name != "laptop" || out[i].Name != "macos" || s == 0)
		}
		for _, j := range running {
			if j.Place == name && slices.Contains(j.Labels, out[i].Label) {
				out[i].Busy++
			}
		}
	}
	out[0].Busy += hidden[name]
	return out
}

// Step is the time between two reports of a demo machine.
const Step = 5 * time.Second

// Run reports the machines to reg, and moves the jobs along, until ctx ends.
func Run(ctx context.Context, reg *machines.Registry, d *Jobs, version string, log *slog.Logger) {
	t := time.NewTicker(Step)
	defer t.Stop()
	for i := 0; ; i++ {
		reports := map[string]machines.Report{}
		for name, script := range scripts {
			rep := script[i%len(script)]
			rep.Version = version
			reports[name] = rep
		}
		if err := d.step(ctx, reports, time.Now()); err != nil && ctx.Err() == nil {
			log.Error("demo jobs not updated", "err", err)
		}
		running := d.Board.Now().Running
		for _, name := range slices.Sorted(maps.Keys(reports)) {
			rep := reports[name]
			rep.Groups = now(name, rep, running)
			reg.Report(name, rep)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
