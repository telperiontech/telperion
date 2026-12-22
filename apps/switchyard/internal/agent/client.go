package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// NewHTTPClient is the agent's client. It follows no redirects: a redirected
// POST would arrive as a GET, so the redirect itself is the error to show.
func NewHTTPClient() *http.Client {
	return &http.Client{
		Timeout:       10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
}

// Client posts reports to the server's agents listener.
type Client struct {
	URL   string // of the server, without a path
	Token string
	HTTP  *http.Client
}

// Send posts one report.
func (c Client) Send(ctx context.Context, rep machines.Report) error {
	body, err := json.Marshal(rep)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(c.URL, "/")+"/agent/v1/report", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	answer, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
	if resp.StatusCode != http.StatusNoContent {
		return fmt.Errorf("the server answered %s: %s", resp.Status, strings.TrimSpace(string(answer)))
	}
	return nil
}
