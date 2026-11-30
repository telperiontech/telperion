package adapter

import (
	"context"
	"errors"
	"io"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// ErrNoLog: the platform has no log for that, not yet (a CI job still
// running) or no longer (past its retention).
var ErrNoLog = errors.New("no log")

// ErrLogHidden: the platform answered without the log; the token Beacon uses
// may not read it.
var ErrLogHidden = errors.New("the platform returned no log: the token may not read it")

// ErrLogTooLarge: the log is larger than Beacon reads in one piece.
var ErrLogTooLarge = errors.New("the log is too large to show here")

// LogPart is a part of a log: its bytes from Start, of a log of Size bytes.
type LogPart struct {
	Start, Size int64
	Body        io.Reader
}

// LogReader reads a CI job's log. Logs are streamed, never kept.
type LogReader interface {
	// JobLog hands read the job's log: all of it (tail 0), or its last tail
	// bytes. ErrNoLog when the CI has none.
	JobLog(ctx context.Context, pkg catalog.Package, job string, tail int64, read func(LogPart) error) error
}

// LogEntry is one entry of a deployment's log.
type LogEntry struct {
	At      time.Time `json:"at,omitzero"`
	Stream  string    `json:"stream,omitempty"` // stdout | stderr
	Command string    `json:"command,omitempty"`
	Output  string    `json:"output"`
	Hidden  bool      `json:"hidden,omitempty"` // the platform's own debug output
}

// DeployLog is a deployment's log so far.
type DeployLog struct {
	Entries []LogEntry
	Status  string
	Done    bool // the deployment has ended; its log will not grow
}

// DeployLogReader reads the log of a started deployment.
type DeployLogReader interface {
	// DeployLog returns the whole log so far. ErrLogHidden when the platform
	// leaves it out; ErrNoLog for a deployment Beacon did not start (no id).
	DeployLog(ctx context.Context, d catalog.Deploy, ref DeployRef) (DeployLog, error)
}
