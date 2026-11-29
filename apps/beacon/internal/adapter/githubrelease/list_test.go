package githubrelease

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

func TestReleases(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/repos/acme/libs/releases" || r.Header.Get("Accept") != "application/vnd.github.full+json" {
			http.Error(w, "unexpected", http.StatusBadRequest)
			return
		}
		if r.URL.Query().Get("page") == "2" {
			_, _ = w.Write([]byte(`[{"tag_name": "lib-v0.1.0", "html_url": "u", "published_at": "2026-01-01T00:00:00Z", "body": "first"}]`))
			return
		}
		var b strings.Builder
		b.WriteString("[")
		for i := range 100 {
			if i > 0 {
				b.WriteString(",")
			}
			fmt.Fprintf(&b, `{"tag_name": "lib-v1.%d.0", "draft": %v, "body": "b", "body_html": "<p>b</p>"}`, 100-i, i == 0)
		}
		b.WriteString("]")
		_, _ = w.Write([]byte(b.String()))
	}))
	defer srv.Close()
	l := Releases{API: githubapi.API{Client: platform.New("t", 5*time.Second), URL: srv.URL, Tokens: tokens{}}}
	rels, err := l.Releases(context.Background(), catalog.Repo{GitHub: "acme/libs"})
	if err != nil {
		t.Fatal(err)
	}
	if len(rels) != 100 || rels[0].Tag != "lib-v1.99.0" || rels[0].BodyHTML != "<p>b</p>" {
		t.Errorf("first page = %d releases, %+v (the draft left out)", len(rels), rels[0])
	}
	last := rels[len(rels)-1]
	if last.Tag != "lib-v0.1.0" || last.Body != "first" || !last.Published.Equal(time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("second page = %+v", last)
	}
}
