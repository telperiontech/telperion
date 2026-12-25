package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

const declaration = `
groups:
  linux:
    label: desktop-box
    offers: [linux, amd64]
    scale_sets: { plain: alice/app, plain-org: your-org }
  android:
    label: desktop-box-android
    offers: [linux, amd64, android]
    limit: 2
    scale_sets: { droid-org: your-org }
`

func parse(t *testing.T, text string) Groups {
	t.Helper()
	gs, err := ParseGroups([]byte(text))
	if err != nil {
		t.Fatal(err)
	}
	return gs
}

func measuring(t *testing.T, code int, health string, log *bytes.Buffer) *Agent {
	return &Agent{
		Power:    func(context.Context) (machines.Power, error) { return machines.AC, nil },
		Capacity: runscaler(t, code, health), Groups: parse(t, declaration), Log: slog.New(slog.NewTextHandler(log, nil)),
	}
}

func TestGroupsInAReport(t *testing.T) {
	var log bytes.Buffer
	a := measuring(t, 200, `{"capacity":{"limit":8,"in_use":4},"scale_sets":[
		{"name":"plain","ready":true,"busy":1,"provisioning":1},{"name":"plain-org","ready":false,"busy":2},{"name":"other","ready":true}]}`, &log)
	want := []machines.Group{
		{Name: "android", Label: "desktop-box-android", Offers: []string{"linux", "amd64", "android"}, Limit: 2, Serves: []machines.Served{{Scope: "your-org"}}},
		{Name: "linux", Label: "desktop-box", Offers: []string{"linux", "amd64"}, Busy: 4, Serves: []machines.Served{{Scope: "alice/app", Ready: true}, {Scope: "your-org"}}},
	}
	for range 2 {
		rep := a.Measure(context.Background())
		if !reflect.DeepEqual(rep.Groups, want) {
			t.Errorf("groups = %+v\nwant %+v", rep.Groups, want)
		}
		if err := rep.Validate(); err != nil {
			t.Error(err)
		}
	}
	if n := strings.Count(log.String(), "no scale set droid-org"); n != 1 {
		t.Errorf("the missing scale set was logged %d times:\n%s", n, log.String())
	}
}

// What a machine offers does not depend on whether its autoscaler works.
func TestGroupsOfASilentAutoscaler(t *testing.T) {
	var log bytes.Buffer
	rep := measuring(t, 503, "", &log).Measure(context.Background())
	if len(rep.Groups) != 2 || rep.Capacity != 0 || rep.Groups[1].Serves[0].Ready || rep.Groups[1].Serves[1].Ready {
		t.Errorf("report = %+v", rep)
	}
	if strings.Contains(log.String(), "no scale set") {
		t.Errorf("log:\n%s", log.String())
	}
}

func TestGroupsFileProblems(t *testing.T) {
	_, err := ParseGroups([]byte(`
groups:
  Linux: { label: "a b", offers: [], scale_sets: { x: your-org } }
  one: { label: box, offers: [linux], limit: 0, scale_sets: { x: a/b/c } }
  two: { label: BOX, offers: [linux] }
`))
	for _, want := range []string{
		`groups."Linux": name`, `groups."Linux": label: "a b"`, `groups."Linux": offers`, `groups."one": limit: at least 1`,
		`groups."one": scale set "x" is in groups."Linux" too`, `groups."one": scope: "a/b/c"`, `groups."two": its name or label is taken`, `groups."two": 1 to`,
	} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("no %q in:\n%v", want, err)
		}
	}
	for in, want := range map[string]string{"groups: {}": "list at least one", "groups: { a: { lable: x } }": "lable", "": "EOF"} {
		if _, err := ParseGroups([]byte(in)); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("ParseGroups(%q) = %v, want %q", in, err, want)
		}
	}
}

// A server of any version takes at most 4,096 bytes, so a file that could make
// a larger report is refused, and the largest allowed one really fits.
func TestLargestReport(t *testing.T) {
	file := func(groups int) string {
		text := "groups:\n"
		for i := range groups {
			text += fmt.Sprintf("  g%d: { label: a-rather-long-label-of-a-machine-%d, offers: [linux, amd64, android, a-rather-long-name-of-an-offer, another-rather-long-name-of-an-offer], limit: 9999, scale_sets: { s%d: a-long-organization-name, t%d: alice/a-long-name } }\n", i, i, i, i)
		}
		return text
	}
	fits := 0
	for n := 1; n <= 16; n++ {
		if _, err := ParseGroups([]byte(file(n))); err != nil {
			if !strings.Contains(err.Error(), "4096") {
				t.Fatal(err)
			}
			break
		}
		fits = n
	}
	if fits == 0 || fits == 16 {
		t.Fatalf("%d groups fit", fits)
	}
	sets := map[string]ScaleSet{}
	for i := range fits {
		sets[fmt.Sprintf("s%d", i)] = ScaleSet{Busy: 9999}
	}
	now, _ := parse(t, file(fits)).now(sets)
	b, _ := json.Marshal(machines.Report{Power: machines.Unknown, Busy: 9999, Capacity: 9999, Version: strings.Repeat("v", 64), Groups: now})
	if len(b) > maxReport {
		t.Errorf("a report of an allowed file has %d bytes", len(b))
	}
}

func TestGroupsSetting(t *testing.T) {
	env := map[string]string{
		"SWITCHYARD_URL": "https://yard.example.com", "SWITCHYARD_AGENT_TOKEN": "t", "SWITCHYARD_RUNSCALER_URL": "http://localhost:8080/healthz",
		"SWITCHYARD_GROUPS": "/groups.yaml", "SWITCHYARD_STATUS_FILE": "/run/status.json",
	}
	read := func(content string, err error) (Settings, error) {
		return ReadSettings(func(k string) string { return env[k] }, func(string) ([]byte, error) { return []byte(content), err })
	}
	if s, err := read(declaration, nil); err != nil || len(s.Groups) != 2 || s.StatusFile != "/run/status.json" {
		t.Errorf("settings = %+v, %v", s, err)
	}
	for want, c := range map[string]struct {
		content string
		err     error
	}{"gone": {"", errors.New("gone")}, "list at least one": {"groups: {}", nil}} {
		if _, err := read(c.content, c.err); err == nil || !strings.Contains(err.Error(), "SWITCHYARD_GROUPS: /groups.yaml") || !strings.Contains(err.Error(), want) {
			t.Errorf("err = %v, want %q", err, want)
		}
	}
}

// TestExampleGroups keeps examples/agent/groups.yaml valid.
func TestExampleGroups(t *testing.T) {
	b, err := os.ReadFile("../../examples/agent/groups.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if gs := parse(t, string(b)); len(gs) != 2 {
		t.Errorf("groups = %+v", gs)
	}
}

// The file is written at every report, also while the server is down.
func TestStatusFile(t *testing.T) {
	var log bytes.Buffer
	dir := t.TempDir()
	path := filepath.Join(dir, "status.json")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	a := measuring(t, 200, `{"capacity":{"limit":8,"in_use":0},"scale_sets":[{"name":"plain","ready":true}]}`, &log)
	a.Keep, a.Every = StatusFile(path).Write, time.Millisecond
	a.Send = func(context.Context, machines.Report) error {
		if _, err := os.Stat(path); err != nil {
			t.Error("the report was sent before it was kept")
		}
		cancel()
		return errors.New("down")
	}
	before := time.Now().Unix()
	a.Run(ctx)
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var got machines.Status
	if err := json.Unmarshal(b, &got); err != nil {
		t.Fatal(err)
	}
	if got.Time < before || got.Capacity != 8 || got.Power != machines.AC || len(got.Groups) != 2 ||
		!reflect.DeepEqual(got.Groups[1].Labels, []string{"self-hosted", "desktop-box"}) || !got.Groups[1].Serves[0].Ready {
		t.Errorf("status = %s", b)
	}
	if left, _ := os.ReadDir(dir); len(left) != 1 {
		t.Errorf("files left: %v", left)
	}
}

// A file that cannot be written stops nothing.
func TestStatusFileFails(t *testing.T) {
	var log bytes.Buffer
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	a := measuring(t, 503, "", &log)
	a.Keep, a.Every = StatusFile(filepath.Join(t.TempDir(), "gone", "status.json")).Write, time.Millisecond
	sent := 0
	a.Send = func(context.Context, machines.Report) error {
		if sent++; sent == 3 {
			cancel()
		}
		return nil
	}
	a.Run(ctx)
	if n := strings.Count(log.String(), "status file"); sent != 3 || n != 1 {
		t.Errorf("sent %d, logged %d times:\n%s", sent, n, log.String())
	}
}
