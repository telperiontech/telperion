package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
	"github.com/telperiontech/telperion/apps/beacon/internal/report"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
)

// The client commands call a running Beacon's automation API (/api/v1), at
// BEACON_URL with the token in BEACON_TOKEN (never a flag: arguments show up
// in process lists and shell history).

// clientCmd is what every client command starts with: its flags (parsed
// anywhere among the arguments), the client and a context that Ctrl-C ends.
type clientCmd struct {
	name string
	fs   *flag.FlagSet
	json *bool
}

func newClientCmd(name string) clientCmd {
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	return clientCmd{name: name, fs: fs, json: fs.Bool("json", false, "print the API's JSON answer instead of text")}
}

// start parses args, expecting want positional arguments (usage names them).
func (cc clientCmd) start(args []string, want int, usage string) (context.Context, *remote.Client, []string, int) {
	pos, err := parseArgs(cc.fs, args)
	if err != nil {
		return nil, nil, nil, 2
	}
	if len(pos) != want {
		return nil, nil, nil, usageFail("usage: beacon %s %s", cc.name, usage)
	}
	ctx, c, code := cc.connect()
	return ctx, c, pos, code
}

// connect is the client of BEACON_URL with BEACON_TOKEN.
func (cc clientCmd) connect() (context.Context, *remote.Client, int) {
	c, err := remote.New(os.Getenv("BEACON_URL"), os.Getenv("BEACON_TOKEN"))
	if err != nil {
		return nil, nil, fail("%s: %v", cc.name, err)
	}
	ctx, _ := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	return ctx, c, 0
}

// show prints what a GET of path answers: as text, or with --json as sent.
func show[T any](ctx context.Context, cc clientCmd, c *remote.Client, path string, text func(T) string) int {
	if *cc.json {
		var raw json.RawMessage
		if err := c.Do(ctx, http.MethodGet, path, nil, &raw); err != nil {
			return apiFail(cc.name, err)
		}
		fmt.Println(string(raw))
		return 0
	}
	var v T
	if err := c.Do(ctx, http.MethodGet, path, nil, &v); err != nil {
		return apiFail(cc.name, err)
	}
	fmt.Print(text(v))
	return 0
}

// apiFail prints an error of a client command: an API error with its code,
// refusals and preview.
func apiFail(name string, err error) int {
	if e := (*remote.Error)(nil); errors.As(err, &e) {
		fmt.Fprintln(os.Stderr, "beacon "+name+": "+report.Error(e))
		return 1
	}
	return fail("%s: %v", name, err)
}

// parseArgs parses flags anywhere among the positional arguments (the flag
// package stops at the first positional one) and answers the positional ones.
func parseArgs(fs *flag.FlagSet, args []string) ([]string, error) {
	var pos []string
	for {
		if err := fs.Parse(args); err != nil {
			return nil, err
		}
		if fs.NArg() == 0 {
			return pos, nil
		}
		pos = append(pos, fs.Arg(0))
		args = fs.Args()[1:]
	}
}

func runID(s string) (int64, error) {
	id, err := strconv.ParseInt(strings.TrimPrefix(s, "#"), 10, 64)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("%q is not a run id", s)
	}
	return id, nil
}

// whoamiCmd: beacon whoami — the token's name and what it may do.
func whoamiCmd(args []string) int {
	cc := newClientCmd("whoami")
	ctx, c, _, code := cc.start(args, 0, "[--json]")
	if c == nil {
		return code
	}
	return show(ctx, cc, c, "/api/v1/whoami", whoamiText)
}

func whoamiText(t token.Caller) string {
	scopes := make([]string, len(t.Policy.Scopes))
	for i, s := range t.Policy.Scopes {
		scopes[i] = string(s)
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%s (%s token): %s\n", t.Name, t.Kind, strings.Join(scopes, ", "))
	limit := func(what string, items []string) {
		if len(items) > 0 {
			fmt.Fprintf(&b, "  only %s: %s\n", what, strings.Join(items, ", "))
		}
	}
	limit("packages", t.Policy.Packages)
	limit("recipes", t.Policy.Recipes)
	kinds := make([]string, len(t.Policy.Kinds))
	for i, k := range t.Policy.Kinds {
		kinds[i] = string(k)
	}
	limit("actions", kinds)
	limit("targets", t.Policy.Targets)
	if t.Expires != nil {
		fmt.Fprintf(&b, "  expires %s\n", t.Expires.UTC().Format("2006-01-02 15:04 UTC"))
	}
	return b.String()
}

// statusCmd: beacon status — every package in one line, stuck gaps first.
func statusCmd(args []string) int {
	cc := newClientCmd("status")
	ctx, c, _, code := cc.start(args, 0, "[--json]")
	if c == nil {
		return code
	}
	return show(ctx, cc, c, "/api/v1/overview", report.Overview)
}

// packageCmd: beacon package NAME — versions, runs and events of a package.
func packageCmd(args []string) int {
	cc := newClientCmd("package")
	ctx, c, pos, code := cc.start(args, 1, "NAME [--json]")
	if c == nil {
		return code
	}
	return show(ctx, cc, c, "/api/v1/packages/"+url.PathEscape(pos[0]), report.Package)
}

// runsCmd: beacon runs [--limit N] — the newest runs.
func runsCmd(args []string) int {
	cc := newClientCmd("runs")
	limit := cc.fs.Int("limit", 20, "how many of the newest runs (at most 200)")
	ctx, c, _, code := cc.start(args, 0, "[--limit N] [--json]")
	if c == nil {
		return code
	}
	return show(ctx, cc, c, fmt.Sprintf("/api/v1/runs?limit=%d", *limit), report.Runs)
}

// runStatusCmd: beacon run-status ID [--wait] — a run with its steps; with
// --wait, followed until it ends (the exit code tells how, see runExit).
func runStatusCmd(args []string) int {
	cc := newClientCmd("run-status")
	wait := cc.fs.Bool("wait", false, "follow the run until it ends; exit 3 if it failed, 4 if it was cancelled")
	ctx, c, pos, code := cc.start(args, 1, "ID [--wait] [--json]")
	if c == nil {
		return code
	}
	id, err := runID(pos[0])
	if err != nil {
		return fail("run-status: %v", err)
	}
	if *wait {
		return follow(ctx, cc, c, id)
	}
	return show(ctx, cc, c, fmt.Sprintf("/api/v1/runs/%d", id), report.Run)
}

// runExit is the exit code of a followed run: 0 done, 3 failed, 4 cancelled.
func runExit(r model.Run) int {
	switch r.State {
	case model.RunFailed:
		return 3
	case model.RunCancelled:
		return 4
	}
	return 0
}
