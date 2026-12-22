package githubapp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// page writes items of the page asked for, and a next link while there are
// more pages.
func page(w http.ResponseWriter, r *http.Request, pages []string) {
	var n int
	_, _ = fmt.Sscan(r.URL.Query().Get("page"), &n)
	if r.URL.Query().Get("per_page") != "100" || n < 1 || n > len(pages) {
		http.Error(w, "unexpected page", http.StatusBadRequest)
		return
	}
	if n < len(pages) {
		w.Header().Set("Link", `<https://elsewhere.example.com/?page=9>; rel="next", <https://elsewhere.example.com/?page=9>; rel="last"`)
	}
	_, _ = w.Write([]byte(pages[n-1]))
}

func TestInstallations(t *testing.T) {
	f, app := newFake(t)
	f.HandleFunc("GET /app/installations", f.asApp(func(w http.ResponseWriter, r *http.Request) {
		page(w, r, []string{
			`[{"id": 42, "account": {"login": "acme", "type": "Organization"}, "repository_selection": "all", "suspended_at": null}]`,
			`[{"id": 43, "account": {"login": "alice", "type": "User"}, "repository_selection": "selected", "suspended_at": "2026-01-02T03:04:05Z"}]`,
		})
	}))
	got, err := app.Installations(context.Background())
	if err != nil || len(got) != 2 {
		t.Fatalf("installations = %+v %v", got, err)
	}
	if i := got[0]; i.ID != 42 || i.Account.Login != "acme" || i.Account.Type != "Organization" || i.RepositorySelection != "all" || i.SuspendedAt != nil {
		t.Errorf("first = %+v", i)
	}
	if i := got[1]; i.ID != 43 || i.Account.Login != "alice" || i.SuspendedAt == nil {
		t.Errorf("second = %+v", i)
	}
}

func TestRepositories(t *testing.T) {
	f, app := newFake(t)
	f.HandleFunc("GET /installation/repositories", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer ghs_42_1" {
			http.Error(w, "not the installation's token", http.StatusUnauthorized)
			return
		}
		w.Header().Set("X-RateLimit-Limit", "100")
		w.Header().Set("X-RateLimit-Remaining", "10")
		w.Header().Set("X-RateLimit-Reset", "9999999999")
		page(w, r, []string{
			`{"total_count": 3, "repositories": [{"id": 1, "full_name": "acme/app", "private": true, "html_url": "https://github.example.com/acme/app"}]}`,
			`{"total_count": 3, "repositories": []}`, // a short page is not the end
			`{"total_count": 3, "repositories": [{"id": 2, "full_name": "acme/lib", "archived": true}]}`,
		})
	})
	got, err := app.Repositories(context.Background(), 42)
	want := []Repository{
		{ID: 1, FullName: "acme/app", Private: true, HTMLURL: "https://github.example.com/acme/app"},
		{ID: 2, FullName: "acme/lib", Archived: true},
	}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("repositories = %+v %v", got, err)
	}
	if m := []Scope{{Permissions: map[string]string{"metadata": "read"}}}; !reflect.DeepEqual(f.minted, m) {
		t.Errorf("minted %+v, want %+v", f.minted, m)
	}
	budgets := app.api.Client
	if s, _ := budgets.Budget(InstallationBudget(42)).Stretch(time.Now()); s != 4 {
		t.Errorf("installation's stretch = %v, want 4", s)
	}
	host := strings.TrimPrefix(app.api.URL, "http://")
	if s, _ := budgets.Budget(host).Stretch(time.Now()); s != 1 {
		t.Errorf("host's stretch = %v, want 1", s)
	}
}

func TestListFailsWhole(t *testing.T) {
	f, app := newFake(t)
	f.HandleFunc("GET /app/installations", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("page") == "2" {
			http.Error(w, "later", http.StatusBadGateway)
			return
		}
		w.Header().Set("Link", `<https://elsewhere.example.com>; rel="next"`)
		_ = json.NewEncoder(w).Encode([]Installation{{ID: 42}})
	})
	got, err := app.Installations(context.Background())
	if got != nil || !httpclient.IsStatus(err, 502) {
		t.Errorf("got %+v %v, want only the 502", got, err)
	}
}
