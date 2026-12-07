package catalog

import (
	"cmp"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/semver"
)

// ImageTag is the image tag a deploy target runs, as a template with one
// {version} placeholder, e.g. "{version}-community". The zero value is the
// default: the bare version, read with or without a "v" prefix.
type ImageTag string

// imageTagPlaceholder is the version's place in an ImageTag.
const imageTagPlaceholder = "{version}"

// ociTag is the distribution spec's tag grammar.
var ociTag = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$`)

// Tag is the tag of a version.
func (t ImageTag) Tag(version string) string {
	return strings.Replace(string(t.template()), imageTagPlaceholder, version, 1)
}

// Matcher compiles the template to read versions back from tags.
func (t ImageTag) Matcher() ImageTagMatcher {
	prefix, suffix, _ := strings.Cut(string(t.template()), imageTagPlaceholder)
	expr := regexp.QuoteMeta(prefix) + "(" + semver.Pattern + ")" + regexp.QuoteMeta(suffix)
	if t == "" {
		expr = "v?" + expr
	}
	return ImageTagMatcher{re: regexp.MustCompile("^" + expr + "$")}
}

// Validate checks that the template has one {version} and renders tags the
// registry accepts.
func (t ImageTag) Validate() error {
	if strings.Count(string(t.template()), imageTagPlaceholder) != 1 {
		return fmt.Errorf("%q needs exactly one %s", t, imageTagPlaceholder)
	}
	if sample := t.Tag("1.0.0-rc.1"); !ociTag.MatchString(sample) {
		return fmt.Errorf("%q renders %q, which is not an image tag", t, sample)
	}
	return nil
}

func (t ImageTag) template() ImageTag {
	return cmp.Or(t, imageTagPlaceholder)
}

// ImageTagMatcher maps image tags to versions through one template.
type ImageTagMatcher struct {
	re *regexp.Regexp
}

// Version is the version a tag names, if the tag fits the template.
func (m ImageTagMatcher) Version(tag string) (string, bool) {
	sub := m.re.FindStringSubmatch(tag)
	if sub == nil {
		return "", false
	}
	return sub[1], true
}

// ImageTags are the tags a version of the package needs in its image
// repository to be deployable: one template per distinct tag its Coolify
// deploys run, the default when it has none.
func (p Package) ImageTags() []ImageTag {
	var out []ImageTag
	for _, d := range p.Deploy {
		if d.Coolify != nil && !slices.Contains(out, d.Coolify.Tag) {
			out = append(out, d.Coolify.Tag)
		}
	}
	if len(out) == 0 {
		return []ImageTag{""}
	}
	return out
}
