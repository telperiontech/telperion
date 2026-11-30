package api

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

// Logs are read from the platforms when someone looks and never stored. The
// endpoints read only what Beacon itself recorded for the step (a CI job of
// its version, the deployment it started), never a URL or id from the
// request alone, so they cannot be pointed at other repos or hosts.

// logTailMax bounds ?tail=: the most of a job's log the page loads at once.
const logTailMax = 4 << 20

// defaultLogEvery is how often a watched deployment's log is read.
const defaultLogEvery = 3 * time.Second

// JobLogTail is the last part of a CI job's log (?tail=N), starting at a
// line: Start is its byte offset in the whole log of Size bytes.
type JobLogTail struct {
	Start int64  `json:"start"`
	Size  int64  `json:"size"`
	Text  string `json:"text"`
}

// jobLog answers a CI job's log for a release or re-run step whose version
// it belongs to. With ?tail=N: its last N bytes (at most logTailMax), as
// JobLogTail. Without: the whole log as text (?download=1: as a file).
func (s server) jobLog(w http.ResponseWriter, r *http.Request) {
	st, p, plat, ok := s.logStep(w, r)
	if !ok {
		return
	}
	if (st.Type != model.StepRelease && st.Type != model.StepRerun) || st.Version == "" {
		writeError(w, http.StatusNotFound, "the step has no CI jobs")
		return
	}
	job, ok, err := s.stepJob(r, st, r.PathValue("job"))
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "no such CI job for this step")
		return
	}
	lr, ok := plat.LogReader(p)
	if !ok {
		writeError(w, http.StatusNotFound, "Beacon cannot read the logs of this package's CI")
		return
	}
	ctx := r.Context()
	if tail, _ := strconv.ParseInt(r.URL.Query().Get("tail"), 10, 64); tail > 0 {
		tail = min(tail, logTailMax)
		var out JobLogTail
		err := lr.JobLog(ctx, p, job.ID, tail, func(part adapter.LogPart) error {
			b, err := io.ReadAll(io.LimitReader(part.Body, tail))
			out = lineStart(part.Start, part.Size, b)
			return err
		})
		if s.logError(w, err) {
			return
		}
		writeJSON(w, http.StatusOK, out)
		return
	}
	_ = http.NewResponseController(w).SetWriteDeadline(time.Time{}) // a long log outlasts the write timeout
	wrote := false
	err = lr.JobLog(ctx, p, job.ID, 0, func(part adapter.LogPart) error {
		h := w.Header()
		h.Set("Content-Type", "text/plain; charset=utf-8")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cache-Control", "no-store")
		if r.URL.Query().Get("download") != "" {
			h.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, logFileName(st, job)))
		}
		w.WriteHeader(http.StatusOK)
		wrote = true
		_, err := io.Copy(w, part.Body)
		return err
	})
	if wrote {
		if err != nil {
			s.Log.Warn("job log cut short", "package", st.Package, "job", job.ID, "err", err)
		}
		return
	}
	s.logError(w, err)
}

// lineStart drops a tail's first, partial line (unless it is the log's
// start).
func lineStart(start, size int64, b []byte) JobLogTail {
	if start > 0 {
		if i := bytes.IndexByte(b, '\n'); i >= 0 {
			b, start = b[i+1:], start+int64(i+1)
		}
	}
	return JobLogTail{Start: start, Size: size, Text: string(b)}
}

// DeployLogMessage is one message of a deploy log stream: "entries" (the
// entries added since the last message, from index From), "end" (the
// deployment has ended: Status), "error" (there is no log to read: Message;
// the stream ends), "problem" (reading failed this time: Message; it goes on).
type DeployLogMessage struct {
	Type    string             `json:"type"`
	From    int                `json:"from,omitempty"`
	Entries []adapter.LogEntry `json:"entries,omitempty"`
	Status  string             `json:"status,omitempty"`
	Message string             `json:"message,omitempty"`
}

// deployLog streams the log of the deployment a deploy step started, as
// server-sent events of DeployLogMessage. The deployment is read every
// LogEvery only while the client stays; each connection starts from the
// first entry.
func (s server) deployLog(w http.ResponseWriter, r *http.Request) {
	st, p, plat, ok := s.logStep(w, r)
	if !ok {
		return
	}
	if st.Type != model.StepDeploy {
		writeError(w, http.StatusNotFound, "the step is not a deploy")
		return
	}
	dr, d, ok := plat.DeployLogReader(p, st.Target)
	if !ok {
		writeError(w, http.StatusNotFound, "Beacon cannot read deployment logs on "+st.Target)
		return
	}
	rc, ok := startSSE(w)
	if !ok {
		return
	}
	ctx := r.Context()
	every := s.LogEvery
	if every <= 0 {
		every = defaultLogEvery
	}
	tick := time.NewTicker(every)
	defer tick.Stop()
	ref := adapter.DeployRef{ID: st.DeployID, URL: st.URL}
	sent := 0
	for {
		var msg *DeployLogMessage
		dl, err := dr.DeployLog(ctx, d, ref)
		switch {
		case ctx.Err() != nil:
			return
		case errors.Is(err, adapter.ErrNoLog):
			sendSSE(w, rc, DeployLogMessage{Type: "error", Message: "Beacon did not start this deployment (the target ran the version already), so it has no log of its own."})
			return
		case errors.Is(err, adapter.ErrLogHidden):
			sendSSE(w, rc, DeployLogMessage{Type: "error", Message: "Coolify returned no log: the API token of " + st.Target + " needs the read:sensitive permission."})
			return
		case errors.Is(err, adapter.ErrLogTooLarge):
			sendSSE(w, rc, DeployLogMessage{Type: "error", Message: err.Error()})
			return
		case err != nil:
			msg = &DeployLogMessage{Type: "problem", Message: "cannot read the deployment, retrying: " + err.Error()}
		case len(dl.Entries) > sent:
			msg = &DeployLogMessage{Type: "entries", From: sent, Entries: dl.Entries[sent:]}
			sent = len(dl.Entries)
		}
		if msg != nil && !sendSSE(w, rc, *msg) {
			return
		}
		if err == nil && dl.Done {
			sendSSE(w, rc, DeployLogMessage{Type: "end", Status: dl.Status})
			return
		}
		if msg == nil {
			fmt.Fprint(w, ": waiting\n\n") // keeps proxies from closing a quiet stream
			if rc.Flush() != nil {
				return
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

// logStep resolves the run's step and its package's platform, answering 404
// for an unknown run, step or package.
func (s server) logStep(w http.ResponseWriter, r *http.Request) (model.Step, catalog.Package, plan.Platform, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return model.Step{}, catalog.Package{}, nil, false
	}
	run, err := s.Store.Run(r.Context(), id)
	if errors.Is(err, store.ErrNoRun) {
		writeError(w, http.StatusNotFound, "not found")
		return model.Step{}, catalog.Package{}, nil, false
	}
	if err != nil {
		s.respond(w, nil, err)
		return model.Step{}, catalog.Package{}, nil, false
	}
	st := run.Step(r.PathValue("key"))
	if st == nil {
		writeError(w, http.StatusNotFound, "no such step")
		return model.Step{}, catalog.Package{}, nil, false
	}
	cat, err := s.Store.LoadCatalog(r.Context())
	if err != nil {
		s.respond(w, nil, err)
		return model.Step{}, catalog.Package{}, nil, false
	}
	p, ok := cat.Package(st.Package)
	if !ok {
		writeError(w, http.StatusNotFound, "the package is no longer in the config")
		return model.Step{}, catalog.Package{}, nil, false
	}
	plat, err := s.Plans.Platform(cat)
	if err != nil {
		s.respond(w, nil, err)
		return model.Step{}, catalog.Package{}, nil, false
	}
	return *st, p, plat, true
}

// stepJob finds a CI job Beacon recorded for the step's version.
func (s server) stepJob(r *http.Request, st model.Step, id string) (model.Job, bool, error) {
	jobs, err := s.Store.Jobs(r.Context(), st.Package, st.Version)
	if err != nil {
		return model.Job{}, false, err
	}
	for _, j := range jobs {
		if j.ID == id {
			return j, true, nil
		}
	}
	return model.Job{}, false, nil
}

// logError answers a log read that failed before anything was written; false
// when there was no error.
func (s server) logError(w http.ResponseWriter, err error) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, adapter.ErrNoLog):
		writeError(w, http.StatusNotFound, "no log: the job has not finished, or its log has expired")
	default:
		s.Log.Error("reading a log failed", "err", err)
		writeError(w, http.StatusBadGateway, "the CI did not answer with the log")
	}
	return true
}

// unsafeName is what a log file's name may not contain.
var unsafeName = regexp.MustCompile(`[^A-Za-z0-9._-]+`)

func logFileName(st model.Step, job model.Job) string {
	return unsafeName.ReplaceAllString(st.Package+"-"+st.Version+"-"+job.Name, "_") + ".log"
}
