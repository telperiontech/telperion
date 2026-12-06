package githubworkflow

import "testing"

func TestPathFilter(t *testing.T) {
	cases := []struct {
		name     string
		patterns []string
		ignore   bool
		path     string
		want     bool
	}{
		{"star stays in a segment", []string{"docs/*"}, false, "docs/a.md", true},
		{"star does not cross /", []string{"docs/*"}, false, "docs/x/a.md", false},
		{"double star crosses /", []string{"docs/**"}, false, "docs/x/a.md", true},
		{"leading double star matches the root", []string{"**/package.json"}, false, "package.json", true},
		{"leading double star matches deep", []string{"**/package.json"}, false, "apps/web/package.json", true},
		{"extension anywhere", []string{"**.lock"}, false, "a/b/pnpm.lock", true},
		{"question mark: optional character", []string{"file?.txt"}, false, "fil.txt", true},
		{"question mark: one", []string{"file?.txt"}, false, "file.txt", true},
		{"question mark: not two", []string{"file?.txt"}, false, "filee.txt", false},
		{"plus: one or more", []string{"ab+c"}, false, "abbbc", true},
		{"plus: not none", []string{"ab+c"}, false, "ac", false},
		{"class", []string{"v[12].txt"}, false, "v2.txt", true},
		{"class miss", []string{"v[12].txt"}, false, "v3.txt", false},
		{"dot is literal", []string{"a.b"}, false, "axb", false},
		{"escape", []string{`a\*b`}, false, "a*b", true},
		{"escape is literal", []string{`a\*b`}, false, "axb", false},
		{"negation after inclusion", []string{"docs/**", "!docs/**/*.md"}, false, "docs/x/a.md", false},
		{"negation keeps the rest", []string{"docs/**", "!docs/**/*.md"}, false, "docs/x/a.js", true},
		{"the last match wins", []string{"!docs/**", "docs/keep/**"}, false, "docs/keep/a", true},
		{"only a negation matches nothing", []string{"!docs/**"}, false, "src/a", false},
		{"ignore lets through what it misses", []string{"docs/**"}, true, "src/a.go", true},
		{"ignore stops what it matches", []string{"docs/**"}, true, "docs/a.md", false},
		{"unset lets everything through", nil, false, "anything", true},
		{"branch glob", []string{"release/*"}, false, "release/1.x", true},
		{"branch glob miss", []string{"release/*"}, false, "main", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := newPathFilter(c.patterns, c.ignore).passes(c.path); got != c.want {
				t.Errorf("%v (ignore %v) on %q = %v, want %v (re %q)", c.patterns, c.ignore, c.path, got, c.want, translate(c.patterns[0]))
			}
		})
	}
}

func TestPathFilterAny(t *testing.T) {
	f := newPathFilter([]string{"pnpm-lock.yaml", "**/package.json"}, false)
	if !f.passesAny([]string{"src/a.ts", "apps/api/package.json"}) {
		t.Error("a matching file among others did not pass")
	}
	if f.passesAny([]string{"src/a.ts", "README.md"}) || f.passesAny(nil) {
		t.Error("unrelated files passed")
	}
}
