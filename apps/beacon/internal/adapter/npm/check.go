package npm

import (
	"context"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
	"github.com/telperiontech/telperion/apps/beacon/internal/secret"
)

var _ adapter.VersionChecker = Artifact{}

// HasVersion asks the registry for one version's manifest
// (GET /{name}/{version}): 200 when it is published, 404 while it is not.
// npmjs.org serves this answer uncached, while the packument Versions reads
// may come from its CDN up to 5 minutes old, so a release waiting for its
// version sees it as soon as it is published.
func (a Artifact) HasVersion(ctx context.Context, pkg catalog.Package, version string) (model.Obs, bool, error) {
	if pkg.Artifact == nil || pkg.Artifact.NPM == nil {
		return model.Obs{}, false, nil
	}
	n := pkg.Artifact.NPM
	h := http.Header{}
	h.Set("Accept", "application/json")
	tok, err := secret.Value(n.Token)
	if err != nil {
		return model.Obs{}, false, err
	}
	if tok != "" {
		h.Set("Authorization", "Bearer "+tok)
	}
	u := n.Registry + "/" + strings.Replace(n.Name, "/", "%2F", 1) + "/" + url.PathEscape(version)
	err = a.Client.Do(ctx, platform.Request{URL: u, Header: h}, func(resp *http.Response) error {
		_, err := io.Copy(io.Discard, resp.Body) // the manifest is not needed, only that it exists
		return err
	})
	switch {
	case platform.IsStatus(err, http.StatusNotFound):
		return model.Obs{}, false, nil
	case err != nil:
		return model.Obs{}, false, err
	}
	return model.Obs{
		Package: pkg.Name, Version: version, Stage: model.Published, State: model.OK, URL: pageURL(n, version),
	}, true, nil
}
