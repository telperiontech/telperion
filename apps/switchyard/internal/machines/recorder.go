package machines

import (
	"context"
	"log/slog"
	"time"
)

// History stores the machines' states (internal/store).
type History interface {
	// Record ends the machine's current state and begins the changed one.
	Record(ctx context.Context, c Change) error
	// Extend confirms every current state until at.
	Extend(ctx context.Context, at time.Time) error
}

// Recorder writes changes to the history on its own goroutine, so a slow disk
// never holds up a report or a status answer.
type Recorder struct {
	History History
	Log     *slog.Logger
	changes chan Change
}

// NewRecorder returns a recorder; Run writes what Add takes.
func NewRecorder(h History, log *slog.Logger) *Recorder {
	return &Recorder{History: h, Log: log, changes: make(chan Change, 1024)}
}

// Add queues a change. With a full queue (the disk hangs) it is dropped.
func (r *Recorder) Add(c Change) {
	select {
	case r.changes <- c:
	default:
		r.Log.Warn("machine history is behind; a change was dropped", "machine", c.Machine)
	}
}

// extendEvery bounds how much history a crash loses.
const extendEvery = time.Minute

// Run writes changes until ctx ends, then the queued ones, and confirms the
// current states up to the end.
func (r *Recorder) Run(ctx context.Context) {
	t := time.NewTicker(extendEvery)
	defer t.Stop()
	for {
		select {
		case c := <-r.changes:
			r.record(ctx, c)
		case <-t.C:
			r.extend(ctx)
		case <-ctx.Done():
			r.finish()
			return
		}
	}
}

func (r *Recorder) finish() {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	for {
		select {
		case c := <-r.changes:
			r.record(ctx, c)
		default:
			r.extend(ctx)
			return
		}
	}
}

func (r *Recorder) record(ctx context.Context, c Change) {
	// A change taken from the queue is written even when ctx ends meanwhile.
	if err := r.History.Record(context.WithoutCancel(ctx), c); err != nil {
		r.Log.Error("machine history not written", "machine", c.Machine, "err", err)
	}
}

func (r *Recorder) extend(ctx context.Context) {
	if err := r.History.Extend(context.WithoutCancel(ctx), time.Now()); err != nil {
		r.Log.Error("machine history not extended", "err", err)
	}
}
