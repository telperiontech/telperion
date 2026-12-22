// Package demo makes up machines for the demo mode: for UI work, screenshots
// and a first look, without a config or an agent.
package demo

import (
	"context"
	"time"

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

// Step is the time between two reports of a demo machine.
const Step = 5 * time.Second

// Past gives the machines a time before the demo's start.
func Past(now time.Time) map[string]machines.Past {
	return map[string]machines.Past{
		"desktop":   {Since: now.Add(-52 * time.Hour), LastSeen: now},
		"laptop":    {Since: now.Add(-35 * time.Minute), LastSeen: now},
		"build-box": {Since: now.Add(-9 * 24 * time.Hour), LastSeen: now},
		"attic":     {Since: now.Add(-4 * time.Hour), LastSeen: now},
		"old-mini":  {Since: now.Add(-80 * time.Hour), LastSeen: now.Add(-3 * time.Hour)},
	}
}

// Run reports the machines to reg until ctx ends.
func Run(ctx context.Context, reg *machines.Registry, version string) {
	t := time.NewTicker(Step)
	defer t.Stop()
	for i := 0; ; i++ {
		for name, script := range scripts {
			rep := script[i%len(script)]
			rep.Version = version
			reg.Report(name, rep)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
