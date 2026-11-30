package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
)

// client calls the automation API in-process, as the caller in ctx.
type client struct{ api http.Handler }

// do sends a request and decodes a 2xx answer into out (when not nil); an
// error answer is a *remote.Error.
func (c client) do(ctx context.Context, method, path string, body any, out any, header ...string) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req := httptest.NewRequestWithContext(ctx, method, path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for i := 0; i+1 < len(header); i += 2 {
		if header[i+1] != "" {
			req.Header.Set(header[i], header[i+1])
		}
	}
	rec := httptest.NewRecorder()
	c.api.ServeHTTP(rec, req)
	return remote.Decode(rec.Code, rec.Body.Bytes(), out)
}

// stream reads the start of a server-sent events route (a deployment's log):
// it stops the handler at the first message after the preamble, or the first
// keep-alive, and answers the data of every message written until then.
func (c client) stream(ctx context.Context, path string) ([]json.RawMessage, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	w := &sseRecorder{ResponseRecorder: httptest.NewRecorder(), stop: cancel}
	c.api.ServeHTTP(w, httptest.NewRequestWithContext(ctx, http.MethodGet, path, nil))
	if w.Code >= 300 {
		return nil, remote.Decode(w.Code, w.Body.Bytes(), nil)
	}
	var out []json.RawMessage
	for line := range strings.SplitSeq(w.Body.String(), "\n") {
		if data, ok := strings.CutPrefix(line, "data: "); ok {
			out = append(out, json.RawMessage(data))
		}
	}
	return out, nil
}

// sseRecorder records a stream and stops it once it has more than its
// preamble ("retry: ...").
type sseRecorder struct {
	*httptest.ResponseRecorder
	stop func()
}

func (w *sseRecorder) Flush() {
	if b := w.Body.String(); strings.Contains(b, "\ndata: ") || strings.Contains(b, ": waiting") {
		w.stop()
	}
}
