package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
	"github.com/telperiontech/telperion/apps/beacon/internal/report"
)

const runUsage = `run WHAT [--dry-run] [--wait] [--key KEY] [--json]

  release PACKAGE [--bump major|minor|patch | --version V] [--deploy TARGET,...]
  deploy PACKAGE --target TARGET [--version V]
  rerun PACKAGE [--version V]
  recipe NAME
  plan FILE|-          an ad-hoc plan as JSON`

// runCmd: beacon run WHAT ... — previews it, and starts it unless the
// preview has errors or the token may not start it. There is no prompt:
// the token's policy is the confirmation. The start expects the preview's
// fingerprint, so what was printed is what starts.
func runCmd(args []string) int {
	cc := newClientCmd("run")
	f := runFlags{
		bump:    cc.fs.String("bump", "", "release: major, minor or patch"),
		version: cc.fs.String("version", "", "release: an exact version instead of a bump; deploy, rerun: the version (default the latest)"),
		target:  cc.fs.String("target", "", "deploy: the target"),
		deploy:  cc.fs.String("deploy", "", "release: the targets to deploy the released version on, comma-separated"),
	}
	key := cc.fs.String("key", "", "an idempotency key: running again with it answers the run it started")
	dryRun := cc.fs.Bool("dry-run", false, "print the preview, start nothing")
	wait := cc.fs.Bool("wait", false, "follow the run until it ends; exit 3 if it failed, 4 if it was cancelled")
	cc.fs.Usage = func() {
		fmt.Fprintf(os.Stderr, "usage: beacon %s\n\n", runUsage)
		cc.fs.PrintDefaults()
	}
	pos, err := parseArgs(cc.fs, args)
	if err != nil {
		return 2
	}
	req, err := f.request(pos)
	if err != nil {
		return fail("run: %v\nusage: beacon %s", err, runUsage)
	}
	ctx, c, code := cc.connect()
	if c == nil {
		return code
	}
	var pv struct {
		plan.Preview
		Refusals []string `json:"refusals"`
	}
	if err := c.Do(ctx, http.MethodPost, "/api/v1/preview", req, &pv); err != nil {
		return apiFail("run", err)
	}
	if !*cc.json {
		fmt.Print(report.Preview(pv.Preview, pv.Refusals))
	}
	blocked := len(pv.Errors) > 0 || len(pv.Refusals) > 0
	if *cc.json && (blocked || *dryRun) {
		printJSON(pv)
	}
	switch {
	case blocked:
		return fail("run: nothing was started")
	case *dryRun:
		return 0
	}
	body := struct {
		plan.Request
		Expect string `json:"expect"`
	}{req, pv.Fingerprint}
	var out struct {
		Run      int64 `json:"run"`
		Replayed bool  `json:"replayed"`
	}
	if err := c.Do(ctx, http.MethodPost, "/api/v1/runs", body, &out, "Idempotency-Key", *key); err != nil {
		return apiFail("run", err)
	}
	switch {
	case *cc.json && !*wait:
		return printJSON(out)
	case *cc.json:
	case out.Replayed:
		fmt.Printf("\nRun %d was started earlier with this key; nothing new started.\n", out.Run)
	default:
		fmt.Printf("\nStarted run %d.\n", out.Run)
	}
	if *wait {
		return follow(ctx, cc, c, out.Run)
	}
	return 0
}

type runFlags struct{ bump, version, target, deploy *string }

// request is what the positional arguments and flags ask to run.
func (f runFlags) request(pos []string) (plan.Request, error) {
	if len(pos) == 0 {
		return plan.Request{}, fmt.Errorf("what to run?")
	}
	kind, rest := pos[0], pos[1:]
	if len(rest) != 1 {
		return plan.Request{}, fmt.Errorf("%s takes one argument", kind)
	}
	switch kind {
	case "release", "deploy", "rerun":
		r := plan.Request{Kind: model.StepType(kind), Package: rest[0], Bump: *f.bump, Version: *f.version, Target: *f.target}
		for t := range strings.SplitSeq(*f.deploy, ",") {
			if t = strings.TrimSpace(t); t != "" {
				if r.Deploy == nil {
					r.Deploy = map[string]bool{}
				}
				r.Deploy[t] = true
			}
		}
		return r, nil
	case "recipe":
		return plan.Request{Recipe: rest[0]}, nil
	case "plan":
		p, err := readPlan(rest[0])
		return plan.Request{Plan: p}, err
	}
	return plan.Request{}, fmt.Errorf("cannot run %q", kind)
}

func readPlan(file string) (*model.Plan, error) {
	var b []byte
	var err error
	if file == "-" {
		b, err = io.ReadAll(os.Stdin)
	} else {
		b, err = os.ReadFile(file)
	}
	if err != nil {
		return nil, err
	}
	var p model.Plan
	if err := json.Unmarshal(b, &p); err != nil {
		return nil, fmt.Errorf("%s: %v", file, err)
	}
	return &p, nil
}

// follow prints a run and then what changes in it until it ends; with
// --json, the run as JSON at each change, one per line.
func follow(ctx context.Context, cc clientCmd, c *remote.Client, id int64) int {
	var last model.Run
	for r, err := range c.Follow(ctx, id) {
		if err != nil {
			return apiFail(cc.name, err)
		}
		if *cc.json {
			_ = json.NewEncoder(os.Stdout).Encode(r)
		} else {
			fmt.Print(changes(last, r))
		}
		last = r
	}
	return runExit(last)
}

// changes is what a person following a run should read: the whole run at
// first, then the steps that changed and, when it changed, the run's line.
func changes(before, now model.Run) string {
	if before.ID == 0 {
		return report.Run(now)
	}
	var b strings.Builder
	for _, st := range now.Steps {
		if old := before.Step(st.Key); old == nil || old.State != st.State || old.Detail != st.Detail || old.URL != st.URL {
			b.WriteString("- " + report.StepLine(st) + "\n")
		}
	}
	if now.State != before.State {
		b.WriteString(report.RunLine(now) + "\n")
	}
	return b.String()
}

func printJSON(v any) int {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	if err := enc.Encode(v); err != nil {
		return fail("%v", err)
	}
	return 0
}

// cancelCmd: beacon cancel ID — steps that have not started will not.
func cancelCmd(args []string) int { return control("cancel", args, "is cancelled") }

// resumeCmd: beacon resume ID [--wait] — a failed or cancelled run starts
// its failed, skipped and cancelled steps over.
func resumeCmd(args []string) int { return control("resume", args, "is resumed") }

func control(name string, args []string, done string) int {
	cc := newClientCmd(name)
	wait := cc.fs.Bool("wait", false, "then follow the run until it ends; exit 3 if it failed, 4 if it was cancelled")
	ctx, c, pos, code := cc.start(args, 1, "ID [--wait]")
	if c == nil {
		return code
	}
	id, err := runID(pos[0])
	if err != nil {
		return fail("%s: %v", name, err)
	}
	if err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/api/v1/runs/%d/%s", id, name), nil, nil); err != nil {
		return apiFail(name, err)
	}
	fmt.Printf("Run %d %s.\n", id, done)
	if *wait {
		return follow(ctx, cc, c, id)
	}
	return 0
}
