package demo

import (
	"context"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// The jobs of the demo always fit what its machines report.
func TestJobsFitTheMachines(t *testing.T) {
	ctx, now := context.Background(), time.Now()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	d, err := NewJobs(ctx, st, now)
	if err != nil {
		t.Fatal(err)
	}
	for i := range 24 {
		reports := map[string]machines.Report{}
		for name, script := range scripts {
			reports[name] = script[i%len(script)]
		}
		if err := d.step(ctx, reports, now.Add(time.Duration(i)*Step)); err != nil {
			t.Fatal(err)
		}
		running := map[string]int{}
		for _, j := range d.Board.Now().Running {
			running[j.Place]++
		}
		for name, r := range reports {
			if running[name] != r.Busy-hidden[name] {
				t.Errorf("step %d: %d jobs on %s, which reports %d busy", i, running[name], name, r.Busy)
			}
		}
	}
	if n := len(d.Board.Now().Queued); n != 5 {
		t.Errorf("%d jobs wait, want 5", n)
	}
	page, total, err := st.History(ctx, store.HistoryQuery{Place: func(match.Job) bool { return true }, Limit: 10})
	if err != nil || len(page) != 10 || total < 300 {
		t.Errorf("history = %d of %d, %v", len(page), total, err)
	}
}
