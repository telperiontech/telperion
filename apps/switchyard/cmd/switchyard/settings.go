package main

import (
	"errors"
	"fmt"
	"log/slog"
	"strconv"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/libs/go-kit/envx"
)

// settings are the server's environment variables. The machines are in the
// YAML config file instead.
type settings struct {
	AgentsAddr    string // reports; reached by the machines through the HTTPS proxy
	AdminAddr     string // UI, JSON API, SSE; keep behind the HTTPS proxy
	InternalAddr  string // status, metrics, health; never published
	LogLevel      slog.Level
	DBPath        string
	ConfigFile    string
	AdminPassword string
	GitHubURL     string // the API; another one only for tests or GitHub Enterprise Server
	Demo          bool   // made-up machines and jobs: no config file, nothing kept
}

// minPasswordLen is the shortest accepted admin password.
const minPasswordLen = 12

func internalAddr(getenv func(string) string) string {
	return envx.Or(getenv, "SWITCHYARD_INTERNAL_ADDR", ":7802")
}

func dbPath(getenv func(string) string) string {
	return envx.Or(getenv, "SWITCHYARD_DB", "/data/switchyard.db")
}

// readSettings reads the environment, naming every problem at once. getenv is
// os.Getenv outside tests.
func readSettings(getenv func(string) string) (settings, error) {
	s := settings{
		AgentsAddr:   envx.Or(getenv, "SWITCHYARD_AGENTS_ADDR", ":7800"),
		AdminAddr:    envx.Or(getenv, "SWITCHYARD_ADMIN_ADDR", ":7801"),
		InternalAddr: internalAddr(getenv),
		DBPath:       dbPath(getenv),
		ConfigFile:   envx.Or(getenv, "SWITCHYARD_CONFIG", "/config/switchyard.yaml"),
		GitHubURL:    envx.Or(getenv, "SWITCHYARD_GITHUB_API", github.DefaultURL),
	}
	var errs []error
	if err := s.LogLevel.UnmarshalText([]byte(envx.Or(getenv, "SWITCHYARD_LOG_LEVEL", "info"))); err != nil {
		errs = append(errs, fmt.Errorf("SWITCHYARD_LOG_LEVEL: %w", err))
	}
	demo, err := strconv.ParseBool(envx.Or(getenv, "SWITCHYARD_DEMO", "false"))
	if err != nil {
		errs = append(errs, errors.New("SWITCHYARD_DEMO: true or false"))
	}
	s.Demo = demo
	pw, err := envx.Secret(getenv, "SWITCHYARD_ADMIN_PASSWORD")
	switch {
	case err != nil:
		errs = append(errs, err)
	case len(pw) < minPasswordLen:
		errs = append(errs, fmt.Errorf("SWITCHYARD_ADMIN_PASSWORD (or _FILE) must be set, at least %d characters", minPasswordLen))
	}
	s.AdminPassword = pw
	return s, errors.Join(errs...)
}
