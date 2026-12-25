package main

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/collect"
	"github.com/telperiontech/telperion/apps/switchyard/internal/config"
	"github.com/telperiontech/telperion/apps/switchyard/internal/decisions"
	"github.com/telperiontech/telperion/apps/switchyard/internal/demo"
	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// source is where the machines and jobs come from: the config with its agents
// and GitHub, or the demo.
type source struct {
	config   config.Config
	store    *store.Store
	machines machines.Options
	board    *jobs.Board // nil without a github section
	// decisions are those of runner-route.
	decisions *decisions.Log
	// feed runs what brings news from inside the server until its context ends.
	feed func(context.Context, *machines.Registry)
	// wake says that a job seems to have started. It must not block.
	wake func()
}

func openSource(ctx context.Context, set settings, log *slog.Logger) (source, error) {
	if set.Demo {
		return openDemo(ctx, log)
	}
	cfg, err := config.Load(set.ConfigFile, config.OSEnv())
	if err != nil {
		return source{}, fmt.Errorf("config %s:\n%w", set.ConfigFile, err)
	}
	st, err := store.Open(ctx, set.DBPath)
	if err != nil {
		return source{}, fmt.Errorf("open database %s: %w", set.DBPath, err)
	}
	past, err := st.Past(ctx)
	if err != nil {
		st.Close()
		return source{}, fmt.Errorf("read the history: %w", err)
	}
	names := []string{}
	for _, m := range cfg.Reporting() {
		names = append(names, m.Name)
	}
	last, err := st.LastReports(ctx, names)
	if err != nil {
		st.Close()
		return source{}, fmt.Errorf("read the last reports: %w", err)
	}
	src := source{
		config: cfg, store: st, decisions: &decisions.Log{},
		machines: machines.Options{Names: names, Past: past, Last: last, Owns: cfg.Places().Owns},
		feed:     func(context.Context, *machines.Registry) {}, wake: func() {},
	}
	if len(cfg.GitHub) == 0 {
		return src, nil
	}
	collector, err := openCollector(ctx, set, cfg, st, log)
	if err != nil {
		st.Close()
		return source{}, fmt.Errorf("read the jobs: %w", err)
	}
	src.board, src.wake = collector.Board(), collector.Wake
	src.feed = func(ctx context.Context, _ *machines.Registry) { collector.Run(ctx) }
	return src, nil
}

func openCollector(ctx context.Context, set settings, cfg config.Config, st *store.Store, log *slog.Logger) (*collect.Collector, error) {
	api := github.NewAPI(set.GitHubURL, version)
	o := collect.Options{Store: st, Machines: cfg.Places(), HistoryDays: cfg.HistoryDays, Log: log}
	for _, g := range cfg.GitHub {
		o.Accounts = append(o.Accounts, github.NewAccount(api, g.Owner, g.AppID, g.Key))
	}
	return collect.New(ctx, o)
}

// openDemo has no config, so no token fits, and a database in memory.
func openDemo(ctx context.Context, log *slog.Logger) (source, error) {
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		return source{}, err
	}
	now := time.Now()
	made, err := demo.NewJobs(ctx, st, now)
	if err != nil {
		st.Close()
		return source{}, err
	}
	past, err := st.Past(ctx)
	if err != nil {
		st.Close()
		return source{}, err
	}
	return source{
		config: config.Config{HistoryDays: demo.PastDays}, store: st, board: made.Board, decisions: made.Decisions, wake: func() {},
		machines: machines.Options{
			Names: demo.Names(), Past: past, Last: demo.Last(now), Owns: demo.Places().Owns,
			Started: now.Add(-2 * machines.OfflineAfter), // its silent machine is offline at once
		},
		feed: func(ctx context.Context, reg *machines.Registry) { demo.Run(ctx, reg, made, version, log) },
	}, nil
}

// busyWatch remembers how busy each machine was.
type busyWatch map[string]int

// rose says whether a machine took another job with this change.
func (b busyWatch) rose(c machines.Change) bool {
	before := b[c.Machine]
	b[c.Machine] = c.State.Busy
	return c.State.Busy > before
}
