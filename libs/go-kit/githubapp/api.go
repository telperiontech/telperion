package githubapp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// API is GitHub's REST API (api.github.com or a GHES / test URL).
type API struct {
	Client *httpclient.Client
	URL    string // e.g. https://api.github.com
}

// Call is one request to the API.
type Call struct {
	Method string // default GET
	Path   string // after API.URL, e.g. /repos/{owner}/{name}/releases?per_page=100
	Token  string // bearer token; "" for an anonymous call
	Body   any    // JSON-encoded when set
	// Accept is the media type asked for; default application/vnd.github+json.
	Accept string
	// ETagKey makes the request conditional (httpclient.ErrNotModified when
	// nothing changed); it scopes the remembered ETag.
	ETagKey string
	// BudgetKey scopes the rate-limit budget (default: the API's host); see
	// InstallationBudget.
	BudgetKey string
}

// Do sends c and decodes a JSON answer into out (nil: the body is ignored,
// e.g. 204 No Content).
func (a API) Do(ctx context.Context, c Call, out any) error {
	return a.do(ctx, c, func(resp *http.Response) error {
		if out == nil {
			_, err := io.Copy(io.Discard, resp.Body)
			return err
		}
		return json.NewDecoder(resp.Body).Decode(out)
	})
}

// Location sends c without following the redirect it answers with, and
// returns where that points: e.g. a job log's short-lived signed URL, which
// is then fetched without the token. Errors are the request's; an answer
// that is not a redirect is one too.
func (a API) Location(ctx context.Context, c Call) (string, error) {
	r, err := a.request(c)
	if err != nil {
		return "", err
	}
	r.NoRedirect = true
	err = a.Client.Do(ctx, r, func(resp *http.Response) error {
		return fmt.Errorf("answered %d, not a redirect", resp.StatusCode)
	})
	var se *httpclient.StatusError
	if !errors.As(err, &se) || se.Code < 300 || se.Code > 399 {
		return "", err
	}
	loc, perr := url.Parse(se.Header.Get("Location"))
	if perr != nil || se.Header.Get("Location") == "" {
		return "", errors.New("a redirect without a usable Location")
	}
	base, _ := url.Parse(r.URL)
	return base.ResolveReference(loc).String(), nil
}

func (a API) do(ctx context.Context, c Call, read func(*http.Response) error) error {
	r, err := a.request(c)
	if err != nil {
		return err
	}
	return a.Client.Do(ctx, r, read)
}

func (a API) request(c Call) (httpclient.Request, error) {
	h := http.Header{}
	h.Set("Accept", "application/vnd.github+json")
	if c.Accept != "" {
		h.Set("Accept", c.Accept)
	}
	h.Set("X-GitHub-Api-Version", "2022-11-28")
	if c.Token != "" {
		h.Set("Authorization", "Bearer "+c.Token)
	}
	r := httpclient.Request{
		Method: c.Method, URL: a.URL + c.Path, Header: h,
		Conditional: c.ETagKey != "", ETagKey: c.ETagKey, BudgetKey: c.BudgetKey,
	}
	if c.Body != nil {
		b, err := json.Marshal(c.Body)
		if err != nil {
			return httpclient.Request{}, err
		}
		r.Body = bytes.NewReader(b)
		h.Set("Content-Type", "application/json")
	}
	return r, nil
}
