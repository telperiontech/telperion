package npm

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

func TestHasVersion(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.EscapedPath() {
		case "/@telperion%2Fjs-utils/1.1.0":
			_, _ = w.Write([]byte(`{"name": "@telperion/js-utils", "version": "1.1.0"}`))
		case "/@telperion%2Fjs-utils/1.2.0":
			http.Error(w, `{"error": "version not found: 1.2.0"}`, http.StatusNotFound)
		default:
			http.Error(w, "unexpected path "+r.URL.EscapedPath(), http.StatusTeapot)
		}
	}))
	defer srv.Close()
	pkg := catalog.Package{Name: "js-utils", Artifact: &catalog.Artifact{NPM: &catalog.NPM{Name: "@telperion/js-utils", Registry: srv.URL}}}
	a := Artifact{Client: platform.New("t", 5*time.Second)}
	ctx := context.Background()

	obs, found, err := a.HasVersion(ctx, pkg, "1.1.0")
	if err != nil || !found || obs.Package != "js-utils" || obs.Version != "1.1.0" || obs.Stage != model.Published || obs.State != model.OK {
		t.Errorf("a published version = %+v %v %v", obs, found, err)
	}
	if _, found, err := a.HasVersion(ctx, pkg, "1.2.0"); err != nil || found {
		t.Errorf("a version not published yet = %v %v, want not found without an error", found, err)
	}
	if _, _, err := a.HasVersion(ctx, pkg, "1.3.0"); err == nil {
		t.Error("an unexpected answer is not an error")
	}
}
