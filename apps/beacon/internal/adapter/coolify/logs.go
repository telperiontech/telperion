package coolify

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

var _ adapter.DeployLogReader = Runtime{}

// maxLog bounds a deployment answer read for its log: Coolify sends the whole
// log on every request, and Beacon decodes it in memory.
const maxLog = 16 << 20

// DeployLog reads a deployment's log (GET /deployments/{uuid}). Coolify
// stores each entry as it is produced, so asking again shows the log growing;
// it leaves "logs" out unless the token may read sensitive data. A
// deployment Beacon adopted (no id) has no log of its own.
func (rt Runtime) DeployLog(ctx context.Context, d catalog.Deploy, ref adapter.DeployRef) (adapter.DeployLog, error) {
	if ref.ID == "" {
		return adapter.DeployLog{}, adapter.ErrNoLog
	}
	r, err := rt.request(d, http.MethodGet, "/deployments/"+url.PathEscape(ref.ID), nil)
	if err != nil {
		return adapter.DeployLog{}, err
	}
	r.Header.Set("Accept", "application/json")
	var dep struct {
		Status string  `json:"status"`
		Logs   *string `json:"logs"`
	}
	err = rt.Client.Do(ctx, r, func(resp *http.Response) error {
		body, err := io.ReadAll(io.LimitReader(resp.Body, maxLog+1))
		if err != nil {
			return err
		}
		if len(body) > maxLog {
			return fmt.Errorf("%w (over %d MB): open it in Coolify", adapter.ErrLogTooLarge, maxLog>>20)
		}
		return json.Unmarshal(body, &dep)
	})
	if err != nil {
		return adapter.DeployLog{}, err
	}
	if dep.Logs == nil {
		return adapter.DeployLog{}, adapter.ErrLogHidden
	}
	entries, err := decodeLog(*dep.Logs)
	if err != nil {
		return adapter.DeployLog{}, err
	}
	return adapter.DeployLog{Entries: entries, Status: dep.Status, Done: ended(dep.Status)}, nil
}

// decodeLog reads Coolify's log: a JSON array, kept as a string, of
// {command, output, type (stdout | stderr), timestamp, hidden, batch}.
func decodeLog(s string) ([]adapter.LogEntry, error) {
	if s == "" {
		return []adapter.LogEntry{}, nil
	}
	var raw []struct {
		Command   *string   `json:"command"`
		Output    string    `json:"output"`
		Type      string    `json:"type"`
		Timestamp time.Time `json:"timestamp"`
		Hidden    bool      `json:"hidden"`
	}
	if err := json.Unmarshal([]byte(s), &raw); err != nil {
		return nil, errors.New("the deployment log is not in the expected form")
	}
	out := make([]adapter.LogEntry, 0, len(raw))
	for _, e := range raw {
		le := adapter.LogEntry{At: e.Timestamp, Stream: e.Type, Output: e.Output, Hidden: e.Hidden}
		if e.Command != nil {
			le.Command = *e.Command
		}
		out = append(out, le)
	}
	return out, nil
}

// ended: the deployment's statuses after which its log no longer grows.
func ended(status string) bool {
	switch status {
	case "finished", "failed", "cancelled-by-user", "cancelled", "skipped":
		return true
	}
	return false
}
