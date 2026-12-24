package observe

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"sync/atomic"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

func TestTiers(t *testing.T) {
	o := DefaultOptions()
	now := time.Now()
	e := &entry{job: Job{Packages: []string{"a"}}}
	if tier, d := o.tier(e, nil, nil, now); tier != TierCold || d != o.Cold {
		t.Errorf("idle = %s %v", tier, d)
	}
	if tier, _ := o.tier(e, nil, map[string]time.Time{"a": now.Add(-time.Minute)}, now); tier != TierWarm {
		t.Errorf("recent change = %s", tier)
	}
	if tier, d := o.tier(e, map[string]bool{"a": true}, nil, now); tier != TierHot || d != o.Hot {
		t.Errorf("pending = %s %v", tier, d)
	}
	e.failures = 3
	if tier, d := o.tier(e, map[string]bool{"a": true}, nil, now); tier != TierBackoff || d != 4*o.Hot {
		t.Errorf("third failure = %s %v", tier, d)
	}
	e.failures = 40
	if _, d := o.tier(e, nil, nil, now); d != o.Cold {
		t.Errorf("backoff is not capped at cold: %v", d)
	}
}

func TestTagObservations(t *testing.T) {
	a, _ := catalog.NewTagMatcher(catalog.DefaultTag, "a")
	ab, _ := catalog.NewTagMatcher(catalog.DefaultTag, "a-b")
	obs := TagObservations([]adapter.Tag{{Name: "a-v1.0.0"}, {Name: "a-b-v2.0.0"}, {Name: "other"}},
		[]string{"a", "a-b"}, []catalog.TagMatcher{a, ab})
	if len(obs) != 2 || obs[0].Package != "a" || obs[1].Package != "a-b" || obs[1].Version != "2.0.0" {
		t.Errorf("obs = %+v", obs)
	}
}

// TestRunPollsStoresAndPublishes runs the loop with fake jobs.
func TestRunPollsStoresAndPublishes(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	var polls atomic.Int32
	published := make(chan Notice, 4)
	s := &Scheduler{
		Store: st, Client: httpclient.New("t", time.Second), Log: slog.New(slog.NewTextHandler(io.Discard, nil)),
		Opt:     Options{Hot: time.Hour, Warm: time.Hour, Cold: time.Hour, WarmFor: time.Hour, Workers: 2, Reload: time.Hour, Timeout: time.Second},
		Publish: func(n Notice) { published <- n },
		Build: func(catalog.Catalog) ([]Job, error) {
			return []Job{
				{Key: "ok", Packages: []string{"p"}, Poll: func(context.Context) (Batch, error) {
					polls.Add(1)
					return Batch{Obs: []model.Obs{{Package: "p", Version: "1.0.0", Stage: model.Tagged, State: model.OK}}}, nil
				}},
				{Key: "broken", Packages: []string{"q"}, Poll: func(context.Context) (Batch, error) {
					return Batch{}, errors.New("down")
				}},
				{Key: "new", Packages: []string{"r"}, Poll: func(context.Context) (Batch, error) {
					return Batch{}, fmt.Errorf("token: %w", adapter.ErrMaybeUnpublished)
				}},
			}, nil
		},
	}
	done := make(chan error)
	go func() { done <- s.Run(ctx) }()

	select {
	case n := <-published:
		if len(n.Packages) != 1 || n.Packages[0] != "p" {
			t.Errorf("published %+v", n)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("nothing was published")
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		st := s.Status()
		// Not pushed yet: the error shows, the schedule stays
		if len(st) == 3 && st[0].Key == "broken" && st[0].Failures == 1 && st[0].Tier == TierBackoff &&
			st[1].Key == "new" && st[1].LastError != "" && st[1].Failures == 0 && st[1].Tier == TierCold {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("status = %+v", st)
		}
		time.Sleep(10 * time.Millisecond)
	}
	cancel()
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if polls.Load() != 1 {
		t.Errorf("polled %d times within an hour-long interval", polls.Load())
	}
}

// TestWakeAndIngest: a wake-up polls a job before its time; pushed
// observations are stored and announced like polled ones.
func TestWakeAndIngest(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	polled := make(chan struct{}, 4)
	published := make(chan Notice, 4)
	s := &Scheduler{
		Store: st, Client: httpclient.New("t", time.Second), Log: slog.New(slog.NewTextHandler(io.Discard, nil)),
		Opt:     Options{Hot: time.Hour, Warm: time.Hour, Cold: time.Hour, WarmFor: time.Hour, Workers: 1, Reload: time.Hour, Timeout: time.Second},
		Publish: func(n Notice) { published <- n },
		Build: func(catalog.Catalog) ([]Job, error) {
			return []Job{{Key: "ci/x", Layer: "ci", Packages: []string{"x"}, Poll: func(context.Context) (Batch, error) {
				polled <- struct{}{}
				return Batch{}, httpclient.ErrNotModified
			}}}, nil
		},
	}
	go func() { _ = s.Run(ctx) }()
	<-polled // the first poll after start
	s.WakePackages("x")
	select {
	case <-polled:
	case <-time.After(5 * time.Second):
		t.Fatal("a wake-up did not poll the job")
	}
	if err := s.Ingest([]model.Obs{{Package: "x", Version: "1.0.0", Stage: model.Built, State: model.OK}}); err != nil {
		t.Fatal(err)
	}
	select {
	case n := <-published:
		if len(n.Packages) != 1 || n.Packages[0] != "x" {
			t.Errorf("notice = %+v", n)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("pushed observations were not announced")
	}
}
