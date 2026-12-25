package store

import (
	"context"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

var t0 = time.Unix(1_760_000_000, 0)

func at(minutes float64) time.Time { return t0.Add(time.Duration(minutes * float64(time.Minute))) }

func open(t *testing.T, path string) *Store {
	t.Helper()
	s, err := Open(context.Background(), path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func record(t *testing.T, s *Store, minute float64, online bool, busy int) {
	t.Helper()
	err := s.Record(context.Background(), machines.Change{Machine: "laptop", At: at(minute), State: machines.State{Online: online, Busy: busy}})
	if err != nil {
		t.Fatal(err)
	}
}

// spans are the stored [since, until] pairs in minutes after t0.
func spans(t *testing.T, s *Store) [][2]float64 {
	t.Helper()
	rows, err := s.db.Query("SELECT since, until FROM machine_states ORDER BY id")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out [][2]float64
	for rows.Next() {
		var a, b int64
		if err := rows.Scan(&a, &b); err != nil {
			t.Fatal(err)
		}
		out = append(out, [2]float64{time.Unix(a, 0).Sub(t0).Minutes(), time.Unix(b, 0).Sub(t0).Minutes()})
	}
	return out
}

func TestHistory(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "s.db")
	s := open(t, path)
	record(t, s, 0, true, 1)
	record(t, s, 10, true, 2)
	if err := s.Extend(ctx, at(12)); err != nil {
		t.Fatal(err)
	}
	s.Close() // a crash: nothing says when it ended

	s = open(t, path)
	record(t, s, 12.5, true, 2) // back within a minute: the same time online
	record(t, s, 20, false, 0)
	record(t, s, 50, true, 0)
	if err := s.Extend(ctx, at(55)); err != nil {
		t.Fatal(err)
	}
	want := [][2]float64{{0, 10}, {10, 12}, {12.5, 20}, {20, 50}, {50, 55}}
	if got := spans(t, s); !reflect.DeepEqual(got, want) {
		t.Errorf("spans = %v, want %v", got, want)
	}

	past, err := s.Past(ctx)
	if err != nil || !past["laptop"].Since.Equal(at(50)) || !past["laptop"].LastSeen.Equal(at(55)) {
		t.Errorf("past = %v, %v", past, err)
	}
	record(t, s, 60, false, 0)
	if n, err := s.Prune(ctx, at(30)); n.States != 3 || err != nil {
		t.Errorf("pruned %+v, %v; want 3 states", n, err)
	}
}

func TestPastJoinsAnUnbrokenTime(t *testing.T) {
	s := open(t, ":memory:")
	record(t, s, 0, true, 1)
	record(t, s, 5, false, 0)
	record(t, s, 30, true, 1)
	record(t, s, 40, true, 2)
	record(t, s, 41, true, 3)
	record(t, s, 45, false, 0)
	past, err := s.Past(context.Background())
	want := machines.Past{Since: at(30), LastSeen: at(45)}
	if err != nil || !past["laptop"].Since.Equal(want.Since) || !past["laptop"].LastSeen.Equal(want.LastSeen) {
		t.Errorf("past = %v, %v; want %v", past["laptop"], err, want)
	}
}

func TestBackup(t *testing.T) {
	dir := t.TempDir()
	s := open(t, filepath.Join(dir, "s.db"))
	record(t, s, 0, true, 1)
	copied := filepath.Join(dir, "copy.db")
	if err := s.Backup(context.Background(), copied, nil); err != nil {
		t.Fatal(err)
	}
	if got := spans(t, open(t, copied)); len(got) != 1 {
		t.Errorf("the copy has %v", got)
	}
}

func TestLastReports(t *testing.T) {
	ctx, path := context.Background(), filepath.Join(t.TempDir(), "s.db")
	s := open(t, path)
	first := machines.Last{Received: at(1), Report: machines.Report{Power: machines.AC, Busy: 1, Capacity: 2}}
	second := machines.Last{Received: at(2), Report: machines.Report{Power: machines.AC, Capacity: 2, Version: "0.3.0", Groups: []machines.Group{
		{Name: "linux", Label: "laptop-box", Offers: []string{"linux"}, Limit: 2, Serves: []machines.Served{{Scope: "acme", Ready: true}}},
	}}}
	for _, last := range []map[string]machines.Last{{"laptop": first, "desktop": first}, {"laptop": second}} {
		if err := s.Remember(ctx, last); err != nil {
			t.Fatal(err)
		}
	}
	s.Close()
	s = open(t, path)
	got, err := s.LastReports(ctx, []string{"laptop", "new"})
	if want := map[string]machines.Last{"laptop": second}; err != nil || !reflect.DeepEqual(got, want) {
		t.Errorf("last = %+v, %v; want %+v", got, err, want)
	}
	// The desktop was not in the config at that start, so its report is gone for good.
	if got, err = s.LastReports(ctx, []string{"desktop"}); err != nil || len(got) != 0 {
		t.Errorf("a removed machine still has %+v, %v", got, err)
	}
}
