package githubcompare

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

func shas(cs []adapter.Commit) string {
	out := make([]string, 0, len(cs))
	for _, c := range cs {
		out = append(out, c.SHA)
	}
	return strings.Join(out, ",")
}

func TestCommits(t *testing.T) {
	var historyPages int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		switch r.URL.Path {
		case "/repos/acme/libs/compare/js-utils-v1.0.0...head":
			// three commits in two pages, oldest first
			if q.Get("page") == "1" {
				_, _ = w.Write([]byte(`{"total_commits": 3, "commits": [{"sha": "a", "commit": {"message": "feat: a"}}, {"sha": "b", "commit": {"message": "fix: b"}}]}`))
				return
			}
			_, _ = w.Write([]byte(`{"total_commits": 3, "commits": [{"sha": "c", "commit": {"message": "chore: c"}}]}`))
		case "/repos/acme/libs/commits":
			historyPages++
			if q.Get("sha") != "head" || (q.Get("path") != "" && q.Get("path") != "libs/js-utils") {
				http.Error(w, "bad query", http.StatusBadRequest)
				return
			}
			if q.Get("path") == "" { // a first release of a package without a path
				_, _ = w.Write([]byte(`[{"sha": "c", "commit": {"message": "chore: c"}}, {"sha": "z", "commit": {"message": "init"}}]`))
				return
			}
			// c and a touch the path; z does too but is older than the tag.
			_, _ = w.Write([]byte(`[{"sha": "c", "commit": {"message": "chore: c"}}, {"sha": "a", "commit": {"message": "feat: a"}}, {"sha": "z", "commit": {"message": "init"}}]`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	c := Changes{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: adapter.Anonymous{}}, WebURL: "https://github.example.com"}
	pkg := catalog.Package{Name: "js-utils", Repo: catalog.Repo{GitHub: "acme/libs"}, Path: "libs/js-utils"}
	ctx := context.Background()

	got, err := c.Commits(ctx, pkg, "js-utils-v1.0.0", "head")
	if err != nil || shas(got.Commits) != "c,a" || got.Partial || got.WebURL != "https://github.example.com/acme/libs" {
		t.Fatalf("with a path = %s %+v %v", shas(got.Commits), got, err)
	}
	if got.Commits[1].Message != "feat: a" {
		t.Errorf("message = %q", got.Commits[1].Message)
	}

	pkg.Path = ""
	if got, err := c.Commits(ctx, pkg, "js-utils-v1.0.0", "head"); err != nil || shas(got.Commits) != "c,b,a" {
		t.Errorf("without a path = %s %v, want the whole compare, newest first", shas(got.Commits), err)
	}

	historyPages = 0
	if got, err := c.Commits(ctx, pkg, "", "head"); err != nil || shas(got.Commits) != "c,z" || historyPages != 1 {
		t.Errorf("first release = %s %v (%d pages)", shas(got.Commits), err, historyPages)
	}
}

func TestCommitsOfALongRangeArePartial(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var b strings.Builder
		b.WriteString(`{"total_commits": 5000, "commits": [`)
		for i := range 100 {
			if i > 0 {
				b.WriteString(",")
			}
			fmt.Fprintf(&b, `{"sha": "%s-%d", "commit": {"message": "x"}}`, r.URL.Query().Get("page"), i)
		}
		b.WriteString("]}")
		_, _ = w.Write([]byte(b.String()))
	}))
	defer srv.Close()
	c := Changes{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: adapter.Anonymous{}}}
	pkg := catalog.Package{Name: "app", Repo: catalog.Repo{GitHub: "acme/app"}}
	got, err := c.Commits(context.Background(), pkg, "v1.0.0", "head")
	if err != nil || !got.Partial || len(got.Commits) != maxPages*100 || got.Commits[0].SHA != "10-99" {
		t.Errorf("= %d commits, partial %v, newest %+v, %v", len(got.Commits), got.Partial, got.Commits[0], err)
	}
}
