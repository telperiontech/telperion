package oci

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

func TestVersionsWithTokenPaginationAndPlatforms(t *testing.T) {
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			if r.URL.Query().Get("scope") != "repository:acme/gate:pull" {
				http.Error(w, "scope", http.StatusBadRequest)
				return
			}
			_, _ = w.Write([]byte(`{"token": "t1"}`))
			return
		}
		if r.Header.Get("Authorization") != "Bearer t1" {
			w.Header().Set("WWW-Authenticate", `Bearer realm="`+srv.URL+`/token",service="test",scope="repository:acme/gate:pull"`)
			http.Error(w, "auth", http.StatusUnauthorized)
			return
		}
		switch {
		case r.URL.Path == "/v2/acme/gate/tags/list" && r.URL.Query().Get("last") == "":
			w.Header().Set("Link", `</v2/acme/gate/tags/list?n=1000&last=1.0.0>; rel="next"`)
			_, _ = w.Write([]byte(`{"tags": ["latest", "1.0.0"]}`))
		case r.URL.Path == "/v2/acme/gate/tags/list":
			_, _ = w.Write([]byte(`{"tags": ["v1.1.0", "sha-abc"]}`))
		case r.URL.Path == "/v2/acme/gate/manifests/v1.1.0":
			_, _ = w.Write([]byte(`{"manifests": [{"platform": {"os": "linux", "architecture": "amd64"}},
				{"platform": {"os": "unknown", "architecture": "unknown"}}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	pkg := catalog.Package{Name: "gate", Artifact: &catalog.Artifact{OCI: &catalog.OCI{
		Registry: strings.TrimPrefix(srv.URL, "http://"), Name: "acme/gate", Insecure: true,
		Platforms: []string{"linux/amd64", "linux/arm64"},
	}}}
	a := &Artifact{Client: httpclient.New("t", 5*time.Second)}
	obs, err := a.Versions(context.Background(), pkg)
	if err != nil {
		t.Fatal(err)
	}
	if len(obs) != 2 {
		t.Fatalf("obs = %+v", obs)
	}
	if o := obs[0]; o.Version != "1.0.0" || o.State != model.OK {
		t.Errorf("1.0.0 = %+v", o)
	}
	if o := obs[1]; o.Version != "1.1.0" || o.State != model.Failed || o.Detail != "missing linux/arm64" {
		t.Errorf("1.1.0 = %+v (only amd64 in the index)", o)
	}
}

// A new package's repository does not exist until its first image is pushed:
// the registry's 404 NAME_UNKNOWN means no version is published, not a failed
// poll (which would back the job off). Other errors stay errors.
func TestVersionsOfAnUnknownRepository(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v2/acme/new/tags/list":
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"errors":[{"code":"NAME_UNKNOWN","message":"repository name not known to registry"}]}`))
		case "/v2/acme/denied/tags/list":
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"errors":[{"code":"DENIED","message":"denied"}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	pkg := func(name string) catalog.Package {
		return catalog.Package{Name: name, Artifact: &catalog.Artifact{OCI: &catalog.OCI{
			Registry: strings.TrimPrefix(srv.URL, "http://"), Name: "acme/" + name, Insecure: true,
		}}}
	}
	a := &Artifact{Client: httpclient.New("t", 5*time.Second)}
	if obs, err := a.Versions(context.Background(), pkg("new")); err != nil || len(obs) != 0 {
		t.Errorf("unknown repository = %+v %v, want no versions and no error", obs, err)
	}
	if _, err := a.Versions(context.Background(), pkg("denied")); !httpclient.IsStatus(err, http.StatusForbidden) {
		t.Errorf("denied = %v, want the 403", err)
	}
	if _, err := a.Versions(context.Background(), pkg("other")); !httpclient.IsStatus(err, http.StatusNotFound) {
		t.Errorf("plain 404 = %v, want the error (a wrong registry path is no empty repository)", err)
	}
}

// ghcr.io refuses an anonymous token for a repository that was never pushed,
// as for a private one. With credentials the same answer is a plain error.
func TestVersionsWithARefusedToken(t *testing.T) {
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"errors":[{"code":"DENIED","message":"requested access to the resource is denied"}]}`))
			return
		}
		w.Header().Set("WWW-Authenticate", `Bearer realm="`+srv.URL+`/token",service="test"`)
		http.Error(w, "auth", http.StatusUnauthorized)
	}))
	defer srv.Close()

	t.Setenv("OCI_TEST_TOKEN", "t")
	for name, c := range map[string]struct {
		token catalog.SecretRef
		maybe bool
	}{
		"anonymous":        {maybe: true},
		"with credentials": {token: catalog.SecretRef{Env: "OCI_TEST_TOKEN"}},
	} {
		pkg := catalog.Package{Name: "new", Artifact: &catalog.Artifact{OCI: &catalog.OCI{
			Registry: strings.TrimPrefix(srv.URL, "http://"), Name: "acme/new", Insecure: true, Token: c.token,
		}}}
		a := &Artifact{Client: httpclient.New("t", 5*time.Second)}
		_, err := a.Versions(context.Background(), pkg)
		if !httpclient.IsStatus(err, http.StatusForbidden) || errors.Is(err, adapter.ErrMaybeUnpublished) != c.maybe {
			t.Errorf("%s = %v, want the 403, maybe unpublished: %v", name, err, c.maybe)
		}
	}
}

// A package whose Coolify deploys run "{version}-community" and the bare
// version: a version is published once both tags are, and the platforms of
// both are checked.
func TestVersionsWithImageTags(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v2/acme/svc/tags/list":
			_, _ = w.Write([]byte(`{"tags": ["1.0.0", "1.0.0-community", "1.1.0", "latest-community", "1.2.0-community"]}`))
		case "/v2/acme/svc/manifests/1.0.0":
			_, _ = w.Write([]byte(`{"manifests": [{"platform": {"os": "linux", "architecture": "amd64"}}]}`))
		case "/v2/acme/svc/manifests/1.0.0-community":
			_, _ = w.Write([]byte(`{"manifests": [{"platform": {"os": "linux", "architecture": "arm64"}}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	pkg := catalog.Package{Name: "svc", Artifact: &catalog.Artifact{OCI: &catalog.OCI{
		Registry: strings.TrimPrefix(srv.URL, "http://"), Name: "acme/svc", Insecure: true,
		Platforms: []string{"linux/amd64", "linux/arm64"},
	}}, Deploy: []catalog.Deploy{
		{Target: "prod", Coolify: &catalog.CoolifyApp{App: "a", Tag: "{version}-community"}},
		{Target: "ee", Coolify: &catalog.CoolifyApp{App: "b"}},
		{Target: "prod-2", Coolify: &catalog.CoolifyApp{App: "c", Tag: "{version}-community"}},
	}}
	a := &Artifact{Client: httpclient.New("t", 5*time.Second)}
	obs, err := a.Versions(context.Background(), pkg)
	if err != nil {
		t.Fatal(err)
	}
	if len(obs) != 1 || obs[0].Version != "1.0.0" {
		t.Fatalf("obs = %+v, want 1.0.0 only (1.1.0 and 1.2.0 lack a tag)", obs)
	}
	if o := obs[0]; o.State != model.Failed || o.Detail != "missing linux/amd64, linux/arm64" {
		t.Errorf("1.0.0 = %+v, want each tag's missing platform", o)
	}

	// Only the community tag is deployed: the bare tags do not count.
	pkg.Deploy = pkg.Deploy[:1]
	pkg.Artifact.OCI.Platforms = nil
	obs, err = a.Versions(context.Background(), pkg)
	if err != nil || len(obs) != 2 || obs[0].Version != "1.0.0" || obs[1].Version != "1.2.0" {
		t.Errorf("community only = %+v %v, want 1.0.0 and 1.2.0", obs, err)
	}
}
