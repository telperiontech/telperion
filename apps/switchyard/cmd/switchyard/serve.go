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

	src, err := openSource(ctx, set, log)
	if err != nil {
		return err
	}
	defer src.store.Close()
	key, err := src.store.Secret(ctx, "admin_session_key", 32)
	if err != nil {
		return fmt.Errorf("session key: %w", err)
	}

	recorder := machines.NewRecorder(src.store, log)
	busy := busyWatch{}
	src.machines.OnChange = func(c machines.Change) {
		recorder.Add(c)
		if busy.rose(c) {
			src.wake()
		}
	}
	src.machines.OnRefused = func(machine string, labels []string) {
		log.Warn("labels refused: a machine's groups are called by its own label in the config, or by that and \"-…\"", "machine", machine, "labels", labels)
	}
	registry := machines.New(src.machines)
	recorder.Last = registry.Last

	background, end := context.WithCancel(ctx)
	var running sync.WaitGroup
	running.Go(func() { registry.Run(background) })
	running.Go(func() { recorder.Run(background) })
	running.Go(func() { pruneDaily(background, src.store, src.config.HistoryDays, log) })
	running.Go(func() { src.feed(background, registry) })
	defer running.Wait() // the recorder's last writes, before the store closes
	defer end()

	agents := httpserver.New(set.AgentsAddr, api.NewAgents(api.AgentOptions{Registry: registry, ByToken: src.config.ByToken, Log: log}))
	internal := httpserver.New(set.InternalAddr, api.NewInternal(api.InternalOptions{Registry: registry, Jobs: src.board, Decisions: src.decisions, Version: version}))
	admin := httpserver.New(set.AdminAddr, api.NewAdmin(api.AdminOptions{
		Registry: registry, Jobs: src.board, Decisions: src.decisions, History: src.store, HistoryDays: src.config.HistoryDays, UI: web.Handler(), Log: log, Version: version, Demo: set.Demo,
		Auth: &session.Auth{Password: set.AdminPassword, Key: key, Cookie: "switchyard_session", AllowBasic: true},
	}))
	// Open SSE streams end with ctx. Otherwise they would hold up the shutdown,
	// and with it the restart that brings the status answers back.
	admin.BaseContext = func(net.Listener) context.Context { return ctx }

	log.Info("switchyard started", "version", version, "agents", set.AgentsAddr, "admin", set.AdminAddr,
		"internal", set.InternalAddr, "machines", len(src.machines.Names), "accounts", len(src.config.GitHub), "demo", set.Demo)
	return httpserver.Run(ctx, 5*time.Second, internal, agents, admin)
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
