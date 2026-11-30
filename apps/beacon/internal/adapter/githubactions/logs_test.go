package githubactions

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

type tokens struct{}

func (tokens) Token(context.Context, string) (string, error)            { return "read-token", nil }
func (tokens) WriteToken(context.Context, string) (string, error)       { return "", nil }
func (tokens) PullRequestToken(context.Context, string) (string, error) { return "", nil }

// blob answers like the blob store GitHub redirects job logs to: "bytes=N-M"
// and "bytes=N-" ranges are honoured, suffix ranges ("bytes=-N") ignored.
func blob(t *testing.T, content string) *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "" {
			t.Error("the token was sent to the blob store")
		}
		if r.URL.Path == "/missing" {
			http.Error(w, "BlobNotFound", http.StatusNotFound)
			return
		}
		spec, ok := strings.CutPrefix(r.Header.Get("Range"), "bytes=")
		first, last, _ := strings.Cut(spec, "-")
		if !ok || first == "" {
			_, _ = io.WriteString(w, content)
			return
		}
		from, _ := strconv.Atoi(first)
		to := len(content) - 1
		if last != "" {
			to, _ = strconv.Atoi(last)
		}
		if from >= len(content) {
			w.Header().Set("Content-Range", fmt.Sprintf("bytes */%d", len(content)))
			w.WriteHeader(http.StatusRequestedRangeNotSatisfiable)
			return
		}
		to = min(to, len(content)-1)
		w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", from, to, len(content)))
		w.WriteHeader(http.StatusPartialContent)
		_, _ = io.WriteString(w, content[from:to+1])
	}))
}

func TestJobLog(t *testing.T) {
	const content = "2026-01-01T10:00:00Z line one\n2026-01-01T10:00:01Z line two\n"
	store := blob(t, content)
	defer store.Close()
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer read-token" {
			http.Error(w, "no token", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/repos/acme/libs/actions/jobs/11/logs":
			http.Redirect(w, r, store.URL+"/logs/11.txt?sig=secret", http.StatusFound)
		case "/repos/acme/libs/actions/jobs/12/logs":
			http.Redirect(w, r, store.URL+"/missing?sig=secret", http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	}))
	defer api.Close()
	pkg := catalog.Package{
		Name: "js-utils", Repo: catalog.Repo{GitHub: "acme/libs"},
		CI: &catalog.CI{GitHubActions: &catalog.GitHubActions{Workflow: "js-utils.publish.yml"}},
	}
	ci := CI{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: api.URL, Tokens: tokens{}}}
	ctx := context.Background()
	read := func(job string, tail int64) (adapter.LogPart, string, error) {
		var part adapter.LogPart
		var text string
		err := ci.JobLog(ctx, pkg, job, tail, func(p adapter.LogPart) error {
			b, err := io.ReadAll(p.Body)
			part, text = p, string(b)
			return err
		})
		return part, text, err
	}

	part, text, err := read("11", 0)
	if err != nil || text != content || part.Start != 0 || part.Size != int64(len(content)) {
		t.Errorf("whole log = %+v %q %v", part, text, err)
	}
	part, text, err = read("11", 10)
	if err != nil || text != content[len(content)-10:] || part.Start != int64(len(content)-10) || part.Size != int64(len(content)) {
		t.Errorf("tail = %+v %q %v", part, text, err)
	}
	if part, text, err = read("11", 1000); err != nil || text != content || part.Start != 0 {
		t.Errorf("a tail longer than the log = %+v %q %v", part, text, err)
	}
	if _, _, err := read("12", 0); !errors.Is(err, adapter.ErrNoLog) {
		t.Errorf("a job without a log blob = %v, want ErrNoLog", err)
	}
	if _, _, err := read("12", 10); !errors.Is(err, adapter.ErrNoLog) {
		t.Errorf("the tail of a job without a log blob = %v, want ErrNoLog", err)
	}
	if _, _, err := read("1/../2", 0); err == nil {
		t.Error("a job id that is not a number was asked for")
	}
}
