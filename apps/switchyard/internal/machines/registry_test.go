package machines

import (
	"reflect"
	"testing"
	"time"
)

// clock is a time source the tests move.
type clock struct{ t time.Time }

func (c *clock) now() time.Time          { return c.t }
func (c *clock) advance(d time.Duration) { c.t = c.t.Add(d) }

var start = time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)

func newTest(past map[string]Past) (*Registry, *clock, *[]Change) {
	c := &clock{t: start}
	var changes []Change
	r := New(Options{Names: []string{"laptop", "desktop"}, Past: past, Now: c.now, OnChange: func(ch Change) { changes = append(changes, ch) }})
	return r, c, &changes
}

func presences(r *Registry) [2]Presence {
	v := r.Views()
	return [2]Presence{v[0].Presence, v[1].Presence}
}

func TestPresence(t *testing.T) {
	r, c, _ := newTest(nil)
	if got := presences(r); got != [2]Presence{Waiting, Waiting} {
		t.Fatalf("at the start: %v", got)
	}
	c.advance(10 * time.Second)
	r.Report("laptop", Report{Power: AC, Busy: 3, Capacity: 8, Version: "1"})
	if got := presences(r); got != [2]Presence{Online, Waiting} {
		t.Fatalf("after a report: %v", got)
	}
	v := r.Views()[0]
	if v.Power != AC || v.Busy != 3 || v.Capacity != 8 || v.Version != "1" || !v.Since.Equal(c.t) || !v.LastReport.Equal(c.t) {
		t.Errorf("view = %+v", v)
	}

	c.advance(51 * time.Second) // 61 s after the start, 51 s after the report
	if got := presences(r); got != [2]Presence{Online, Offline} {
		t.Fatalf("without Settle: %v", got)
	}
	c.advance(10 * time.Second)
	v = r.Views()[0]
	if v.Presence != Offline || v.Since != nil || v.Power != "" || v.Busy != 0 || !v.LastReport.Equal(start.Add(10*time.Second)) {
		t.Errorf("offline view = %+v", v)
	}
	if v := r.Views()[1]; v.LastReport != nil {
		t.Errorf("a machine that never reported has a last report: %v", v.LastReport)
	}
}

func TestChangesAreRecordedOnce(t *testing.T) {
	r, c, changes := newTest(nil)
	full := Report{Power: AC, Busy: 8, Capacity: 8}
	r.Report("laptop", full)
	for range 3 {
		c.advance(15 * time.Second)
		r.Report("laptop", full)
		r.Settle()
	}
	last := c.t
	c.advance(5 * time.Minute) // both are silent
	r.Settle()
	r.Settle()
	c.advance(time.Minute)
	r.Report("laptop", Report{Power: Battery, Capacity: 8})

	want := []Change{
		{Machine: "laptop", At: start, State: State{Online: true, Power: AC, Busy: 8, Capacity: 8}},
		{Machine: "laptop", At: last.Add(OfflineAfter)},
		{Machine: "desktop", At: start.Add(OfflineAfter)},
		{Machine: "laptop", At: c.t, State: State{Online: true, Power: Battery, Capacity: 8}},
	}
	if !reflect.DeepEqual(*changes, want) {
		t.Errorf("changes = %+v\nwant %+v", *changes, want)
	}
}

// A report after a long silence is two changes even when no Settle ran between.
func TestReportAfterSilence(t *testing.T) {
	r, c, changes := newTest(nil)
	r.Report("laptop", Report{Power: AC})
	c.advance(time.Hour)
	r.Report("laptop", Report{Power: AC})
	if len(*changes) != 3 || (*changes)[1].State.Online || !r.Views()[0].Since.Equal(c.t) {
		t.Errorf("changes = %+v, since %v", *changes, r.Views()[0].Since)
	}
}

func TestStatus(t *testing.T) {
	r, c, _ := newTest(map[string]Past{"desktop": {Since: start.Add(-time.Hour), LastSeen: start}})
	r.Report("laptop", Report{Power: Battery, Busy: 1, Capacity: 4})
	want := Status{Time: start.Unix(), Power: Battery, Busy: 1, Capacity: 4}
	c.advance(time.Hour)
	if got, ok := r.Status("laptop"); !ok || !reflect.DeepEqual(got, want) {
		t.Errorf("status = %+v %v, want the last report with its old time", got, ok)
	}
	for _, name := range []string{"desktop", "nobody"} {
		if _, ok := r.Status(name); ok {
			t.Errorf("%s has a status without a report", name)
		}
	}
	if r.Report("nobody", Report{}) {
		t.Error("took a report of an unknown machine")
	}
}

// A short restart of the server does not restart "online since".
func TestPast(t *testing.T) {
	since := start.Add(-24 * time.Hour)
	r, c, _ := newTest(map[string]Past{
		"laptop":  {Since: since, LastSeen: start.Add(-20 * time.Second)},
		"desktop": {Since: since, LastSeen: start.Add(-time.Hour)},
	})
	if v := r.Views()[1]; v.Presence != Waiting || !v.LastReport.Equal(start.Add(-time.Hour)) {
		t.Errorf("before a report: %+v", v)
	}
	c.advance(5 * time.Second)
	r.Report("laptop", Report{Power: AC})
	r.Report("desktop", Report{Power: AC})
	v := r.Views()
	if !v[0].Since.Equal(since) || !v[1].Since.Equal(c.t) {
		t.Errorf("since = %v and %v", v[0].Since, v[1].Since)
	}
}

func TestSubscribe(t *testing.T) {
	r, c, _ := newTest(nil)
	ch, cancel := r.Subscribe()
	defer cancel()
	seen := func() bool {
		select {
		case <-ch:
			return true
		default:
			return false
		}
	}
	rep := Report{Power: AC, Capacity: 2}
	r.Report("laptop", rep)
	r.Report("desktop", rep)
	if !seen() || seen() {
		t.Error("two unread changes are not one notice")
	}
	r.Report("laptop", rep)
	if seen() {
		t.Error("an unchanged report was announced")
	}
	c.advance(2 * time.Minute)
	r.Settle()
	if !seen() {
		t.Error("going offline was not announced")
	}
}

func TestValidate(t *testing.T) {
	if err := (Report{Power: Unknown, Busy: 9, Capacity: 8}).Validate(); err != nil {
		t.Errorf("busy above capacity (a lowered limit) is refused: %v", err)
	}
	for _, r := range []Report{{}, {Power: "solar"}, {Power: AC, Busy: -1}, {Power: AC, Capacity: 1e6}, {Power: AC, Version: string(make([]byte, 65))}} {
		if r.Validate() == nil {
			t.Errorf("%+v is valid", r)
		}
	}
}
