// Command switchyard is a small self-hosted panel for people who run GitHub
// Actions jobs on a few machines of their own: which machine is up, and how
// full it is. It also serves the machine status that runner-route routes by.
package main

import (
	"fmt"
	"os"

	"github.com/telperiontech/telperion/libs/go-kit/health"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

const usage = `usage: switchyard [command]

  serve          run the server (default)
  backup FILE|-  write a consistent copy of the database (- = stdout)
  healthcheck    exit 0 if the running server is healthy
  version        print the version

Settings are read from SWITCHYARD_* environment variables; see the README.
`

func main() {
	command, args := "serve", []string(nil)
	if len(os.Args) > 1 {
		command, args = os.Args[1], os.Args[2:]
	}
	switch command {
	case "serve":
		if err := serve(); err != nil {
			// Not through slog, which would put a list of problems on one line.
			fmt.Fprintf(os.Stderr, "switchyard: %v\n", err)
			os.Exit(1)
		}
	case "backup":
		os.Exit(backup(args))
	case "healthcheck":
		os.Exit(health.Check(internalAddr(os.Getenv)))
	case "version", "--version":
		fmt.Println(version)
	case "help", "-h", "--help":
		fmt.Print(usage)
	default:
		fmt.Fprint(os.Stderr, usage)
		os.Exit(2)
	}
}
