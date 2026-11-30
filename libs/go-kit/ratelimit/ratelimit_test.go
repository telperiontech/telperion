package ratelimit

import (
	"strconv"
	"testing"
	"time"
)

func TestLimiter(t *testing.T) {
	now := time.Unix(1000, 0)
	l := &Limiter{Rate: 1, Burst: 3, Now: func() time.Time { return now }}

	for i := range 3 {
		if ok, _ := l.Allow("a", 1); !ok {
			t.Fatalf("request %d of the burst refused", i)
		}
	}
	ok, wait := l.Allow("a", 1)
	if ok || wait != time.Second {
		t.Fatalf("after the burst: ok %v, wait %v", ok, wait)
	}
	if ok, _ := l.Allow("b", 1); !ok {
		t.Fatal("another key shares the bucket")
	}

	now = now.Add(1500 * time.Millisecond)
	if ok, _ := l.Allow("a", 1); !ok {
		t.Fatal("not refilled after 1.5 s")
	}
	if ok, wait := l.Allow("a", 1); ok || wait != 500*time.Millisecond {
		t.Fatalf("half a token left: ok %v, wait %v", ok, wait)
	}

	if ok, wait := l.Allow("c", 5); ok || wait != 2*time.Second {
		t.Fatalf("cost above the burst: ok %v, wait %v", ok, wait)
	}
	now = now.Add(time.Hour)
	if ok, _ := l.Allow("a", 3); !ok {
		t.Fatal("refilled beyond the burst or not at all")
	}
	if ok, _ := l.Allow("a", 1); ok {
		t.Fatal("refilled beyond the burst")
	}
}

func TestPrune(t *testing.T) {
	now := time.Unix(1000, 0)
	l := &Limiter{Rate: 1, Burst: 2, Now: func() time.Time { return now }}
	for i := range pruneAt {
		l.Allow(strconv.Itoa(i), 1)
	}
	l.Allow("busy", 2)
	now = now.Add(time.Second) // every bucket but busy is full again
	l.Allow("new", 1)
	if len(l.buckets) != 2 {
		t.Fatalf("%d buckets after pruning, want busy and new", len(l.buckets))
	}
}
