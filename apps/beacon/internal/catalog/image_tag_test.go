package catalog

import "testing"

func TestImageTag(t *testing.T) {
	for _, c := range []struct {
		tmpl ImageTag
		tag  string
		ok   bool
		want string
	}{
		{"", "1.2.3", true, "1.2.3"},
		{"", "v1.2.3", true, "1.2.3"},
		{"", "1.2.3-community", true, "1.2.3-community"},
		{"", "latest", false, ""},
		{"{version}-community", "1.2.3-community", true, "1.2.3"},
		{"{version}-community", "1.2.3-rc.1-community", true, "1.2.3-rc.1"},
		{"{version}-community", "1.2.3", false, ""},
		{"{version}-community", "v1.2.3-community", false, ""},
		{"v{version}.ce", "v1.2.3.ce", true, "1.2.3"},
	} {
		got, ok := c.tmpl.Matcher().Version(c.tag)
		if ok != c.ok || got != c.want {
			t.Errorf("%q.Version(%q) = %q %v, want %q %v", c.tmpl, c.tag, got, ok, c.want, c.ok)
		}
		if ok && c.tmpl != "" && c.tmpl.Tag(got) != c.tag {
			t.Errorf("%q.Tag(%q) = %q, want %q", c.tmpl, got, c.tmpl.Tag(got), c.tag)
		}
	}
	for tmpl, valid := range map[ImageTag]bool{
		"": true, "{version}-community": true, "community": false, "{version}-{version}": false,
		"{version}/x": false, "-{version}": false,
	} {
		if err := tmpl.Validate(); (err == nil) != valid {
			t.Errorf("%q.Validate() = %v, want valid %v", tmpl, err, valid)
		}
	}
}

func TestPackageImageTags(t *testing.T) {
	p := Package{Deploy: []Deploy{{HTTPCheck: &HTTPCheck{}}}}
	if got := p.ImageTags(); len(got) != 1 || got[0] != "" {
		t.Errorf("without Coolify deploys = %q, want the default", got)
	}
	p.Deploy = append(p.Deploy, Deploy{Coolify: &CoolifyApp{Tag: "{version}-ce"}}, Deploy{Coolify: &CoolifyApp{Tag: "{version}-ce"}})
	if got := p.ImageTags(); len(got) != 1 || got[0] != "{version}-ce" {
		t.Errorf("one template twice = %q", got)
	}
}
