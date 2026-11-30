package remote

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"iter"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Client calls a Beacon's automation API over HTTP with a token.
type Client struct {
	base  string
	token string
	http  *http.Client
}

// waitStep is how long one request of Follow waits for a change; the server
// allows up to 120 s.
const waitStep = 60 * time.Second

// New is a client of the Beacon at base (its ingest listener, e.g.
// https://beacon.example.com) with an automation token.
func New(base, token string) (*Client, error) {
	u, err := url.Parse(base)
	switch {
	case base == "":
		return nil, errors.New("no Beacon URL: set BEACON_URL")
	case err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "":
		return nil, fmt.Errorf("BEACON_URL %q is not an http(s) URL", base)
	case token == "":
		return nil, errors.New("no token: set BEACON_TOKEN")
	}
	return &Client{
		base:  strings.TrimSuffix(base, "/"),
		token: token,
		http:  &http.Client{Timeout: waitStep + 30*time.Second},
	}, nil
}

// Do sends a request to path (e.g. /api/v1/overview) and decodes the answer
// with Decode. Headers are name/value pairs; an empty value is left out.
func (c *Client) Do(ctx context.Context, method, path string, body, out any, header ...string) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, rd)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for i := 0; i+1 < len(header); i += 2 {
		if header[i+1] != "" {
			req.Header.Set(header[i], header[i+1])
		}
	}
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	err = Decode(res.StatusCode, b, out)
	if e := (*Error)(nil); errors.As(err, &e) {
		secs, _ := strconv.Atoi(res.Header.Get("Retry-After"))
		e.RetryAfter = time.Duration(secs) * time.Second
	}
	return err
}

// Follow yields a run as it is now and then at each change, until it has
// ended (done, failed or cancelled) or an error, which it yields last. A
// rate-limited request is sent again after the time the server names.
func (c *Client) Follow(ctx context.Context, id int64) iter.Seq2[model.Run, error] {
	return func(yield func(model.Run, error) bool) {
		path := fmt.Sprintf("/api/v1/runs/%d", id)
		for {
			var r model.Run
			err := c.Do(ctx, http.MethodGet, path, nil, &r)
			if e := (*Error)(nil); errors.As(err, &e) && e.Code == "rate_limited" {
				if err = sleep(ctx, max(e.RetryAfter, time.Second)); err == nil {
					continue
				}
			}
			if !yield(r, err) || err != nil || r.State != model.RunRunning {
				return
			}
			path = fmt.Sprintf("/api/v1/runs/%d?wait=%s", id, waitStep)
		}
	}
}

func sleep(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}
