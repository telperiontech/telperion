package notify

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

type sent struct {
	am  string
	run int64
}

type fakeSender struct {
	sent []sent
	fail error
}

func (f *fakeSender) Send(_ context.Context, am catalog.Alertmanager, run model.Run, _ string, _ time.Time) error {
	if f.fail != nil {
		return f.fail
	}
	f.sent = append(f.sent, sent{am.Name, run.ID})
	return nil
}

type harness struct {
	t   *testing.T
	ctx context.Context
	st  *store.Store
	snd *fakeSender
	n   *Notifier
	now time.Time
}

func newHarness(t *testing.T, notify *catalog.Notify) *harness {
	t.Helper()
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	if err := st.SaveCatalog(ctx, catalog.Catalog{Notify: notify}); err != nil {
		t.Fatal(err)
	}
	h := &harness{t: t, ctx: ctx, st: st, snd: &fakeSender{}, now: time.Unix(1_800_000_000, 0)}
	st.SetClock(func() time.Time { return h.now })
	h.n = &Notifier{Store: st, Sender: h.snd, Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Now: func() time.Time { return h.now }}
	return h
}

func (h *harness) run(state model.RunState) int64 {
	h.t.Helper()
	id, err := h.st.CreateRun(h.ctx, model.Run{Title: "t", Source: "ui", Actor: "a"})
	if err != nil {
		h.t.Fatal(err)
	}
	if state != model.RunRunning {
		if err := h.st.FinishRun(h.ctx, id, state); err != nil {
			h.t.Fatal(err)
		}
	}
	return id
}

func (h *harness) pass() {
	h.t.Helper()
	if err := h.n.Pass(h.ctx); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) unreported() int {
	h.t.Helper()
	runs, err := h.st.UnreportedRuns(h.ctx)
	if err != nil {
		h.t.Fatal(err)
	}
	return len(runs)
}

var twoAlertmanagers = &catalog.Notify{Alertmanagers: []catalog.Alertmanager{
	{Name: "all", On: []model.RunState{model.RunCancelled, model.RunDone, model.RunFailed}},
	{Name: "failures", On: []model.RunState{model.RunFailed}},
}}

func TestReportsFinishedRunsOnce(t *testing.T) {
	h := newHarness(t, twoAlertmanagers)
	done, failed, running := h.run(model.RunDone), h.run(model.RunFailed), h.run(model.RunRunning)
	h.pass()
	h.pass()
	want := []sent{{"all", done}, {"all", failed}, {"failures", failed}}
	if len(h.snd.sent) != len(want) {
		t.Fatalf("sent %v, want %v", h.snd.sent, want)
	}
	for i := range want {
		if h.snd.sent[i] != want[i] {
			t.Errorf("sent %v, want %v", h.snd.sent, want)
		}
	}
	if err := h.st.FinishRun(h.ctx, running, model.RunCancelled); err != nil {
		t.Fatal(err)
	}
	h.pass()
	if last := h.snd.sent[len(h.snd.sent)-1]; len(h.snd.sent) != 4 || last != (sent{"all", running}) {
		t.Errorf("after the third run finished: %v", h.snd.sent)
	}
}

func TestRetriesThenGivesUp(t *testing.T) {
	h := newHarness(t, twoAlertmanagers)
	h.run(model.RunFailed)
	h.snd.fail = errors.New("connection refused")
	h.pass()
	if h.unreported() != 1 {
		t.Fatal("a failed send marked the run reported")
	}
	h.now = h.now.Add(DefaultGiveUp + time.Minute)
	h.pass()
	if h.unreported() != 0 {
		t.Fatal("still retrying after GiveUp")
	}
}

func TestResumedRunIsReportedAgain(t *testing.T) {
	h := newHarness(t, twoAlertmanagers)
	id := h.run(model.RunFailed)
	h.pass()
	if err := h.st.ReopenRun(h.ctx, id); err != nil {
		t.Fatal(err)
	}
	h.pass() // running again: nothing to report
	if err := h.st.FinishRun(h.ctx, id, model.RunDone); err != nil {
		t.Fatal(err)
	}
	h.pass()
	if last := h.snd.sent[len(h.snd.sent)-1]; len(h.snd.sent) != 3 || last != (sent{"all", id}) {
		t.Errorf("sent %v", h.snd.sent)
	}
}

func TestWithoutNotifyRunsAreDropped(t *testing.T) {
	h := newHarness(t, nil)
	h.run(model.RunDone)
	h.pass()
	if len(h.snd.sent) != 0 || h.unreported() != 0 {
		t.Errorf("sent %v, unreported %d", h.snd.sent, h.unreported())
	}
}
