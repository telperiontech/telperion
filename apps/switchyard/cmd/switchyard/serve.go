package main

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/api"
	"github.com/telperiontech/telperion/apps/switchyard/internal/config"
	"github.com/telperiontech/telperion/apps/switchyard/internal/demo"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
	"github.com/telperiontech/telperion/apps/switchyard/internal/web"
	"github.com/telperiontech/telperion/libs/go-kit/httpserver"
	"github.com/telperiontech/telperion/libs/go-kit/session"
)

// serve runs the server until SIGINT/SIGTERM or until a listener fails.
func serve() error {
	set, err := readSettings(os.Getenv)
	if err != nil {
		return fmt.Errorf("settings:\n%w", err)
	}
	log := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: set.LogLevel}))
	slog.SetDefault(log)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	src, err := openSource(ctx, set)
	if err != nil {
		return err
	}
	defer src.store.Close()
	key, err := src.store.Secret(ctx, "admin_session_key", 32)
	if err != nil {
		return fmt.Errorf("session key: %w", err)
	}

	recorder := machines.NewRecorder(src.store, log)
	src.machines.OnChange = recorder.Add
	registry := machines.New(src.machines)

	background, end := context.WithCancel(ctx)
	var running sync.WaitGroup
	running.Go(func() { registry.Run(background) })
	running.Go(func() { recorder.Run(background) })
	running.Go(func() { pruneDaily(background, src.store, src.config.HistoryDays, log) })
	running.Go(func() { src.feed(background, registry) })
	defer running.Wait() // the recorder's last writes, before the store closes
	defer end()

	agents := httpserver.New(set.AgentsAddr, api.NewAgents(api.AgentOptions{Registry: registry, ByToken: src.config.ByToken, Log: log}))
	internal := httpserver.New(set.InternalAddr, api.NewInternal(registry, version))
	admin := httpserver.New(set.AdminAddr, api.NewAdmin(api.AdminOptions{
		Registry: registry, UI: web.Handler(), Log: log, Version: version, Demo: set.Demo,
		Auth: &session.Auth{Password: set.AdminPassword, Key: key, Cookie: "switchyard_session", AllowBasic: true},
	}))
	// Open SSE streams end with ctx. Otherwise they would hold up the shutdown,
	// and with it the restart that brings the status answers back.
	admin.BaseContext = func(net.Listener) context.Context { return ctx }

	log.Info("switchyard started", "version", version, "agents", set.AgentsAddr, "admin", set.AdminAddr,
		"internal", set.InternalAddr, "machines", len(src.machines.Names), "demo", set.Demo)
	return httpserver.Run(ctx, 5*time.Second, internal, agents, admin)
}

// source is where the machines come from: the config and its agents, or the demo.
type source struct {
	config   config.Config
	store    *store.Store
	machines machines.Options
	// feed reports machines from inside the server; only the demo does.
	feed func(context.Context, *machines.Registry)
}

func openSource(ctx context.Context, set settings) (source, error) {
	if set.Demo {
		return openDemo(ctx)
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
	return source{
		config: cfg, store: st, machines: machines.Options{Names: names, Past: past},
		feed: func(context.Context, *machines.Registry) {},
	}, nil
}

// openDemo has no config, so no token fits, and a database in memory.
func openDemo(ctx context.Context) (source, error) {
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		return source{}, err
	}
	now := time.Now()
	return source{
		config: config.Config{HistoryDays: 1}, store: st,
		machines: machines.Options{
			Names: demo.Names(), Past: demo.Past(now),
			Started: now.Add(-2 * machines.OfflineAfter), // its silent machine is offline at once
		},
		feed: func(ctx context.Context, reg *machines.Registry) { demo.Run(ctx, reg, version) },
	}, nil
}

// pruneDaily deletes history older than days, at the start and once a day.
func pruneDaily(ctx context.Context, st *store.Store, days int, log *slog.Logger) {
	t := time.NewTicker(24 * time.Hour)
	defer t.Stop()
	for {
		if n, err := st.Prune(ctx, time.Now().AddDate(0, 0, -days)); err != nil {
			log.Error("old history not deleted", "err", err)
		} else if n != (store.Pruned{}) {
			log.Info("old history deleted", "states", n.States, "jobs", n.Jobs, "days", days)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
