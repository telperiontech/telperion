package api

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

// jobLogText is every fake job's log; job "gone" has none.
const jobLogText = "first line\nsecond line\nthird line\n"

type fakeLogs struct{}

func (fakeLogs) JobLog(_ context.Context, _ catalog.Package, job string, tail int64, read func(adapter.LogPart) error) error {
	if job == "gone" {
		return adapter.ErrNoLog
	}
	start := int64(0)
	if tail > 0 {
		start = max(0, int64(len(jobLogText))-tail)
	}
	return read(adapter.LogPart{Start: start, Size: int64(len(jobLogText)), Body: strings.NewReader(jobLogText[start:])})
}

// deployReads counts the reads of the fake deployment log: it grows by one
// entry per read and ends at the third.
var deployReads atomic.Int32

type fakeDeployLogs struct{}

func (fakeDeployLogs) DeployLog(_ context.Context, _ catalog.Deploy, ref adapter.DeployRef) (adapter.DeployLog, error) {
	switch ref.ID {
	case "":
		return adapter.DeployLog{}, adapter.ErrNoLog
	case "hidden":
		return adapter.DeployLog{}, adapter.ErrLogHidden
	}
	n := int(deployReads.Add(1))
	dl := adapter.DeployLog{Status: "in_progress"}
	for i := range min(n, 2) {
		dl.Entries = append(dl.Entries, adapter.LogEntry{Output: fmt.Sprint("entry ", i), Stream: "stdout", Hidden: i == 1})
	}
	if n >= 3 {
		dl.Status, dl.Done = "finished", true
	}
	return dl, nil
}

func logRun(t *testing.T, st *store.Store, deployID string) int64 {
	t.Helper()
	ctx := context.Background()
	id, err := st.CreateRun(ctx, model.Run{Title: "logs", Source: "ui", Actor: "admin", Steps: []model.Step{
		{Key: "rel", Type: model.StepRelease, Package: "stuck", Version: "1.0.0", State: model.StepRunning},
		{Key: "live", Type: model.StepDeploy, Package: "stuck", Version: "1.0.0", Target: "main", DeployID: deployID, State: model.StepRunning},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.SaveJobs(ctx, "stuck", "1.0.0", []model.Job{
		{ID: "11", Run: "77", Name: "build / publish", Status: "completed", Conclusion: "success", Steps: []model.JobStep{}},
		{ID: "gone", Run: "77", Name: "old", Status: "completed", Conclusion: "success", Steps: []model.JobStep{}},
	}); err != nil {
		t.Fatal(err)
	}
	return id
}

func get(t *testing.T, url string) *http.Response {
	t.Helper()
	req, _ := http.NewRequest(http.MethodGet, url, nil)
	req.SetBasicAuth("admin", "a long admin password")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { resp.Body.Close() })
	return resp
}

func TestJobLog(t *testing.T) {
	srv, st, _ := newServer(t)
	id := logRun(t, st, "dep-1")
	base := fmt.Sprintf("%s/api/runs/%d/steps/rel/logs/jobs/", srv.URL, id)

	resp := get(t, base+"11")
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK || string(body) != jobLogText || !strings.HasPrefix(resp.Header.Get("Content-Type"), "text/plain") {
		t.Errorf("whole log = %d %q", resp.StatusCode, body)
	}
	resp = get(t, base+"11?download=1")
	if cd := resp.Header.Get("Content-Disposition"); cd != `attachment; filename="stuck-1.0.0-build_publish.log"` {
		t.Errorf("download = %q", cd)
	}

	// The last 15 bytes start inside "second line": the tail starts at the next line.
	resp = get(t, base+"11?tail=15")
	var tail JobLogTail
	if err := json.NewDecoder(resp.Body).Decode(&tail); err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("tail = %d %v", resp.StatusCode, err)
	}
	if tail.Text != "third line\n" || tail.Start != int64(len(jobLogText)-len("third line\n")) || tail.Size != int64(len(jobLogText)) {
		t.Errorf("tail = %+v", tail)
	}

	if resp := get(t, base+"gone"); resp.StatusCode != http.StatusNotFound {
		t.Errorf("a job without a log = %d", resp.StatusCode)
	}
	if resp := get(t, base+"999"); resp.StatusCode != http.StatusNotFound {
		t.Errorf("a job Beacon did not record = %d", resp.StatusCode)
	}
	if resp := get(t, fmt.Sprintf("%s/api/runs/%d/steps/live/logs/jobs/11", srv.URL, id)); resp.StatusCode != http.StatusNotFound {
		t.Errorf("a job log of a deploy step = %d", resp.StatusCode)
	}
}

// messages reads a deploy log stream until it ends.
func messages(t *testing.T, resp *http.Response) []DeployLogMessage {
	t.Helper()
	var out []DeployLogMessage
	sc := bufio.NewScanner(resp.Body)
	for sc.Scan() {
		data, ok := strings.CutPrefix(sc.Text(), "data: ")
		if !ok {
			continue
		}
		var m DeployLogMessage
		if err := json.Unmarshal([]byte(data), &m); err != nil {
			t.Fatal(err)
		}
		out = append(out, m)
	}
	return out
}

func TestDeployLogStream(t *testing.T) {
	srv, st, _ := newServer(t)
	deployReads.Store(0)
	id := logRun(t, st, "dep-1")

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/api/runs/%d/steps/live/logs/deploy", srv.URL, id), nil)
	req.SetBasicAuth("admin", "a long admin password")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if ct := resp.Header.Get("Content-Type"); ct != "text/event-stream" {
		t.Fatalf("content type = %q", ct)
	}
	got := messages(t, resp)
	if len(got) != 3 {
		t.Fatalf("messages = %+v, want two batches and the end", got)
	}
	if m := got[0]; m.Type != "entries" || m.From != 0 || len(m.Entries) != 1 || m.Entries[0].Output != "entry 0" {
		t.Errorf("first = %+v", m)
	}
	if m := got[1]; m.Type != "entries" || m.From != 1 || len(m.Entries) != 1 || !m.Entries[0].Hidden {
		t.Errorf("second = %+v (only the new entry)", m)
	}
	if m := got[2]; m.Type != "end" || m.Status != "finished" {
		t.Errorf("last = %+v", m)
	}

	for _, c := range []struct{ deploy, want string }{
		{"hidden", "read:sensitive"},
		{"", "did not start this deployment"},
	} {
		id := logRun(t, st, c.deploy)
		got := messages(t, get(t, fmt.Sprintf("%s/api/runs/%d/steps/live/logs/deploy", srv.URL, id)))
		if len(got) != 1 || got[0].Type != "error" || !strings.Contains(got[0].Message, c.want) {
			t.Errorf("deployment %q: messages = %+v, want an error naming %q", c.deploy, got, c.want)
		}
	}
	if resp := get(t, fmt.Sprintf("%s/api/runs/%d/steps/rel/logs/deploy", srv.URL, id)); resp.StatusCode != http.StatusNotFound {
		t.Errorf("a deploy log of a release step = %d", resp.StatusCode)
	}
}
