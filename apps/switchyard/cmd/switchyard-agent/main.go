// Command switchyard-agent runs on each machine that takes jobs. It tells the
// Switchyard server what the machine runs on and how many job slots are busy.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/telperiontech/telperion/apps/switchyard/internal/agent"
	"github.com/telperiontech/telperion/apps/switchyard/internal/agent/power"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

const usage = `usage: switchyard-agent [command]

  (no command)  report this machine every 15 s
  check         print what would be reported, once, and send nothing
  version       print the version

Settings (environment):

  SWITCHYARD_URL                 the server's agent address
  SWITCHYARD_AGENT_TOKEN[_FILE]  this machine's token, or a file holding it
  SWITCHYARD_RUNSCALER_URL       runscaler's /healthz
  SWITCHYARD_GROUPS              optional: a file that says what the machine offers
  SWITCHYARD_STATUS_FILE         optional: also keep the status for runner-route here
`

func main() {
	command := "run"
	if len(os.Args) > 1 {
		command = os.Args[1]
	}
	switch command {
	case "run", "check":
		os.Exit(run(command == "check"))
	case "version", "--version":
		fmt.Println(version)
	case "help", "-h", "--help":
		fmt.Print(usage)
	default:
		fmt.Fprint(os.Stderr, usage)
		os.Exit(2)
	}
}

func run(checkOnly bool) int {
	s, err := agent.ReadSettings(os.Getenv, os.ReadFile)
	if err != nil {
		fmt.Fprintf(os.Stderr, "switchyard-agent: settings:\n%v\n", err)
		return 1
	}
	log := slog.New(slog.NewTextHandler(os.Stderr, nil))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	client := agent.NewHTTPClient()
	a := &agent.Agent{
		Power:    power.Read,
		Capacity: agent.Runscaler{URL: s.RunscalerURL, Client: client},
		Send:     agent.Client{URL: s.URL, Token: s.Token, HTTP: client}.Send,
		Groups:   s.Groups,
		Version:  version,
		Log:      log,
	}
	if s.StatusFile != "" {
		a.Keep = s.StatusFile.Write
	}
	if checkOnly {
		_ = json.NewEncoder(os.Stdout).Encode(a.Measure(ctx))
		return 0
	}
	log.Info("agent started", "version", version, "server", s.URL, "runscaler", s.RunscalerURL, "groups", len(s.Groups), "status file", string(s.StatusFile))
	a.Run(ctx)
	log.Info("agent stopped")
	return 0
}
