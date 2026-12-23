package demo

import (
	"context"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/stats"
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
	if err != nil || len(page) != 10 || total < 3000 {
		t.Errorf("history = %d of %d, %v", len(page), total, err)
	}
}

// The machines were as busy as their jobs say, so the use page adds up.
func TestThePastFitsTheJobs(t *testing.T) {
	ctx, now := context.Background(), time.Now().Truncate(time.Second)
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	if _, err := NewJobs(ctx, st, now); err != nil {
		t.Fatal(err)
	}
	r, err := stats.Read(ctx, st, stats.Query{From: now.AddDate(0, 0, -30), To: now, Machines: Names(), Jobs: true, Places: Places()})
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range r.Places[:len(Names())] {
		if want := p.Jobs.Seconds + int64(hidden[p.Name])*p.Time.Online; p.Time.Busy != want {
			t.Errorf("%s was busy for %d slot-seconds, its jobs say %d", p.Name, p.Time.Busy, want)
		}
		if p.Time.Busy > p.Time.Slots {
			t.Errorf("%s was busier than it can be: %+v", p.Name, *p.Time)
		}
	}
	past, err := st.Past(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]machines.Past{
		"desktop":  {Since: now.Add(-52 * time.Hour), LastSeen: now},
		"old-mini": {Since: now.Add(-80 * time.Hour), LastSeen: now.Add(-3 * time.Hour)},
	} {
		if got := past[name]; !got.Since.Equal(want.Since) || !got.LastSeen.Equal(want.LastSeen) {
			t.Errorf("%s: %v, want %v", name, got, want)
		}
	}
}
