// Package oci reports the published versions of an image on a
// distribution-spec registry (ghcr.io, Docker Hub, Harbor, ...): its tags,
// paginated, through the registry's bearer token flow. A version is published
// when every tag its deploy targets run is (catalog.Package.ImageTags: by
// default the bare version, with or without "v"; "{version}-community" when a
// Coolify deploy says so). For the newest version it checks that every
// expected platform (linux/amd64, linux/arm64, ...) is in each tag's index.
package oci

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/semver"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// maxPages bounds pagination of a tag list (1000 tags per page).
const maxPages = 20

// Artifact implements adapter.Artifact. Use one value (it remembers the
// platform check of each package's newest version).
type Artifact struct {
	Client *httpclient.Client

	mu      sync.Mutex
	checked map[string]platformCheck // package → newest version's check
}

var _ adapter.Artifact = (*Artifact)(nil)

type platformCheck struct {
	tags    string // the checked tags, joined
	missing []string
}

// Versions lists the versions whose every image tag is in the repository.
func (a *Artifact) Versions(ctx context.Context, pkg catalog.Package) ([]model.Obs, error) {
	if pkg.Artifact == nil || pkg.Artifact.OCI == nil {
		return nil, nil
	}
	o := pkg.Artifact.OCI
	reg := registry{client: a.Client, o: o}
	tags, err := reg.tags(ctx)
	if err != nil {
		return nil, err
	}
	versions := published(pkg.ImageTags(), tags)
	var out []model.Obs
	newest := -1
	for i, v := range versions {
		out = append(out, model.Obs{Package: pkg.Name, Version: v.version, Stage: model.Published, State: model.OK, URL: pageURL(o, v.tags[0])})
		if newest < 0 || semver.CompareStrings(v.version, versions[newest].version) > 0 {
			newest = i
		}
	}
	if newest < 0 || len(o.Platforms) == 0 {
		return out, nil
	}
	missing, err := a.missingPlatforms(ctx, reg, pkg.Name, versions[newest].tags)
	if err != nil {
		return nil, err
	}
	if len(missing) > 0 {
		out[newest].State, out[newest].Detail = model.Failed, "missing "+strings.Join(missing, ", ")
	}
	return out, nil
}

// imageVersion is a published version and its tags, one per template.
type imageVersion struct {
	version string
	tags    []string
}

// published reads versions from tags through each template and keeps those
// that every template has a tag of, in the order of the tags.
func published(templates []catalog.ImageTag, tags []string) []imageVersion {
	matchers := make([]catalog.ImageTagMatcher, len(templates))
	for i, t := range templates {
		matchers[i] = t.Matcher()
	}
	var order []string
	found := map[string][]string{}
	for _, tag := range tags {
		for i, m := range matchers {
			v, ok := m.Version(tag)
			if !ok {
				continue
			}
			if found[v] == nil {
				found[v] = make([]string, len(matchers))
				order = append(order, v)
			}
			found[v][i] = cmp.Or(found[v][i], tag)
		}
	}
	var out []imageVersion
	for _, v := range order {
		if !slices.Contains(found[v], "") {
			out = append(out, imageVersion{version: v, tags: found[v]})
		}
	}
	return out
}

// missingPlatforms are the expected platforms that the index of one of the
// tags lacks.
func (a *Artifact) missingPlatforms(ctx context.Context, reg registry, pkg string, tags []string) ([]string, error) {
	key := strings.Join(tags, " ")
	a.mu.Lock()
	c, ok := a.checked[pkg]
	a.mu.Unlock()
	if ok && c.tags == key {
		return c.missing, nil
	}
	indexes := make([]map[string]bool, len(tags))
	for i, tag := range tags {
		have, err := reg.platforms(ctx, tag)
		if err != nil {
			return nil, err
		}
		indexes[i] = have
	}
	var missing []string
	for _, p := range reg.o.Platforms {
		if slices.ContainsFunc(indexes, func(have map[string]bool) bool { return !have[p] }) {
			missing = append(missing, p)
		}
	}
	a.mu.Lock()
	if a.checked == nil {
		a.checked = map[string]platformCheck{}
	}
	a.checked[pkg] = platformCheck{tags: key, missing: missing}
	a.mu.Unlock()
	return missing, nil
}

func pageURL(o *catalog.OCI, tag string) string {
	if o.Registry == "registry-1.docker.io" {
		return "https://hub.docker.com/r/" + strings.TrimPrefix(o.Name, "library/") + "/tags?name=" + tag
	}
	return ""
}

// registry talks to one repository of a registry.
type registry struct {
	client *httpclient.Client
	o      *catalog.OCI
	token  string
}

func (r *registry) base() string {
	scheme := "https"
	if r.o.Insecure {
		scheme = "http"
	}
	return scheme + "://" + r.o.Registry + "/v2/" + r.o.Name
}

var nextLink = regexp.MustCompile(`<([^>]+)>;\s*rel="?next"?`)

func (r *registry) tags(ctx context.Context) ([]string, error) {
	var all []string
	next := r.base() + "/tags/list?n=1000"
	for page := 0; next != "" && page < maxPages; page++ {
		var body struct {
			Tags []string `json:"tags"`
		}
		var link string
		err := r.get(ctx, next, "application/json", func(resp *http.Response) error {
			link = resp.Header.Get("Link")
			return json.NewDecoder(resp.Body).Decode(&body)
		})
		if unknownRepository(err) {
			return nil, nil // nothing pushed yet: no version is published
		}
		if err != nil {
			return nil, err
		}
		all = append(all, body.Tags...)
		next = ""
		if m := nextLink.FindStringSubmatch(link); m != nil {
			next = m[1]
			if strings.HasPrefix(next, "/") {
				next = strings.SplitN(r.base(), "/v2/", 2)[0] + next
			}
		}
	}
	return all, nil
}

// unknownRepository reports the distribution spec's answer for a repository
// that does not exist yet (404 NAME_UNKNOWN): a package whose image was never
// pushed. It is no error: polling it as one would back the job off to the
// cold interval, so the first image of a new package would be noticed only
// minutes after its push. A registry denying access answers 401/403 instead,
// which stays an error (see fetchToken for ghcr.io's 403).
func unknownRepository(err error) bool {
	var se *httpclient.StatusError
	return asStatus(err, &se) && se.Code == http.StatusNotFound && strings.Contains(se.Body, "NAME_UNKNOWN")
}

const manifestTypes = "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, " +
	"application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"

// platforms lists the os/arch[/variant] entries of a tag's image index. A
// single-platform manifest has none.
func (r *registry) platforms(ctx context.Context, tag string) (map[string]bool, error) {
	var idx struct {
		Manifests []struct {
			Platform struct {
				OS           string `json:"os"`
				Architecture string `json:"architecture"`
				Variant      string `json:"variant"`
			} `json:"platform"`
		} `json:"manifests"`
	}
	err := r.get(ctx, r.base()+"/manifests/"+tag, manifestTypes, func(resp *http.Response) error {
		return json.NewDecoder(resp.Body).Decode(&idx)
	})
	if err != nil {
		return nil, err
	}
	have := map[string]bool{}
	for _, m := range idx.Manifests {
		p := m.Platform.OS + "/" + m.Platform.Architecture
		if p == "unknown/unknown" { // attestation manifests
			continue
		}
		have[p] = true
		if m.Platform.Variant != "" {
			have[p+"/"+m.Platform.Variant] = true
		}
	}
	return have, nil
}

// get sends a GET with the registry token, fetching one on the first 401.
func (r *registry) get(ctx context.Context, u, accept string, read func(*http.Response) error) error {
	do := func() error {
		h := http.Header{}
		h.Set("Accept", accept)
		if r.token != "" {
			h.Set("Authorization", "Bearer "+r.token)
		}
		return r.client.Do(ctx, httpclient.Request{URL: u, Header: h}, read)
	}
	err := do()
	var se *httpclient.StatusError
	if !asStatus(err, &se) || se.Code != http.StatusUnauthorized || r.token != "" {
		return err
	}
	if r.token, err = r.fetchToken(ctx, se.Header.Get("WWW-Authenticate")); err != nil {
		return fmt.Errorf("registry token: %w", err)
	}
	return do()
}
