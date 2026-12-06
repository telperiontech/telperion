// Package notify reports finished plan runs (notify in the config file).
//
// The store is the outbox: a run that finished and is not marked reported is
// sent on the next pass, so a restart or an Alertmanager that is down for a
// while loses nothing. A pass runs when a run changes (a broker notice) and
// every Interval; a run that still cannot be sent after GiveUp is dropped.
package notify

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/alertmanager"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

// Sender delivers a run's alert to one Alertmanager (alertmanager.Sender).
type Sender interface {
	Send(ctx context.Context, am catalog.Alertmanager, run model.Run, webURL string, now time.Time) error
}

var _ Sender = alertmanager.Sender{}

// Notifier reports finished runs.
type Notifier struct {
	Store    *store.Store
	Sender   Sender
	Log      *slog.Logger
	Now      func() time.Time
	Interval time.Duration // between passes (retries); default 1 min
	GiveUp   time.Duration // after a run finished; default 6 h
}

// Defaults of Notifier.
const (
	DefaultInterval = time.Minute
	DefaultGiveUp   = 6 * time.Hour
)

// Run works until ctx ends. notices are the broker's; those that name runs
// start a pass at once.
func (n *Notifier) Run(ctx context.Context, notices <-chan observe.Notice) error {
	tick := time.NewTicker(or(n.Interval, DefaultInterval))
	defer tick.Stop()
	for {
		if err := n.Pass(ctx); err != nil && ctx.Err() == nil {
			n.Log.Error("notify pass failed", "err", err)
		}
		if err := waitForRuns(ctx, tick.C, notices); err != nil {
			return nil
		}
	}
}

// waitForRuns returns at the next tick or notice that names runs, or with
// ctx's error.
func waitForRuns(ctx context.Context, tick <-chan time.Time, notices <-chan observe.Notice) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-tick:
			return nil
		case notice := <-notices:
			if len(notice.Runs) > 0 {
				return nil
			}
		}
	}
}

// Pass sends every finished run not yet reported, with the catalog as it is
// now.
func (n *Notifier) Pass(ctx context.Context) error {
	runs, err := n.Store.UnreportedRuns(ctx)
	if err != nil || len(runs) == 0 {
		return err
	}
	cat, err := n.Store.LoadCatalog(ctx)
	if err != nil {
		return err
	}
	settings := or(cat.Notify, &catalog.Notify{})
	var errs []error
	for _, run := range runs {
		errs = append(errs, n.report(ctx, settings, run))
	}
	return errors.Join(errs...)
}

// report sends one run everywhere it goes and marks it reported once every
// send went through, or once it is too old to retry.
func (n *Notifier) report(ctx context.Context, settings *catalog.Notify, run model.Run) error {
	now := n.now()
	var errs []error
	for _, am := range settings.Alertmanagers {
		if am.Reports(run.State) {
			if err := n.Sender.Send(ctx, am, run, settings.WebURL, now); err != nil {
				errs = append(errs, fmt.Errorf("alertmanager %s: %w", am.Name, err))
			}
		}
	}
	failed := errors.Join(errs...)
	switch {
	case failed == nil:
	case now.Sub(run.Finished) > or(n.GiveUp, DefaultGiveUp):
		n.Log.Error("run not reported, giving up", "run", run.ID, "err", failed)
	default:
		n.Log.Warn("run not reported yet, will retry", "run", run.ID, "err", failed)
		return nil
	}
	return n.Store.MarkReported(ctx, run.ID)
}

func (n *Notifier) now() time.Time {
	if n.Now != nil {
		return n.Now()
	}
	return time.Now()
}

func or[T comparable](v, def T) T {
	var zero T
	if v == zero {
		return def
	}
	return v
}
