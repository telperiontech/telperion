package githubworkflow

import "testing"

func TestParseTrigger(t *testing.T) {
	cases := []struct {
		name   string
		src    string
		branch string
		files  []string
		runs   bool // runs on a push to branch
		paths  bool // and those files start it
	}{
		{"scalar", "on: push\n", "main", []string{"a"}, true, true},
		{"list", "on: [push, workflow_dispatch]\n", "main", []string{"a"}, true, true},
		{"mapping without filters", "on:\n  push:\n  workflow_dispatch:\n", "main", []string{"a"}, true, true},
		{"no push", "on: [workflow_dispatch]\n", "main", []string{"a"}, false, true},
		{"no push in mapping", "on:\n  pull_request:\n    branches: [main]\n", "main", nil, false, false},
		{"branches", "on:\n  push:\n    branches: [main]\n", "main", []string{"a"}, true, true},
		{"other branch", "on:\n  push:\n    branches: [main]\n", "dev", []string{"a"}, false, true},
		{"branches-ignore", "on:\n  push:\n    branches-ignore: ['dev/**']\n", "dev/x", []string{"a"}, false, true},
		{"branches-ignore lets others", "on:\n  push:\n    branches-ignore: ['dev/**']\n", "main", []string{"a"}, true, true},
		{"tags only", "on:\n  push:\n    tags: ['v*']\n", "main", []string{"a"}, false, true},
		{"tags and branches", "on:\n  push:\n    tags: ['v*']\n    branches: [main]\n", "main", []string{"a"}, true, true},
		{"paths match", "on:\n  push:\n    branches: [main]\n    paths: [pnpm-lock.yaml, '**/package.json']\n", "main",
			[]string{"apps/api/package.json"}, true, true},
		{"paths miss", "on:\n  push:\n    paths: [pnpm-lock.yaml]\n", "main", []string{"src/a.ts"}, true, false},
		{"paths-ignore", "on:\n  push:\n    paths-ignore: ['docs/**']\n", "main", []string{"docs/a.md"}, true, false},
		{"quoted on", "'on':\n  push:\n    paths: [x]\n", "main", []string{"x"}, true, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f, err := parseTrigger([]byte("name: base\n" + c.src + "jobs: {}\n"))
			if err != nil {
				t.Fatal(err)
			}
			if got := f.runsOn(c.branch); got != c.runs {
				t.Errorf("runs on %s = %v, want %v (%+v)", c.branch, got, c.runs, f)
			}
			if got := f.paths.passesAny(c.files); c.files != nil && got != c.paths {
				t.Errorf("paths pass %v = %v, want %v", c.files, got, c.paths)
			}
		})
	}
}

func TestParseTriggerErrors(t *testing.T) {
	if _, err := parseTrigger([]byte("on: [push\n")); err == nil {
		t.Error("broken YAML accepted")
	}
	if _, err := parseTrigger([]byte("on:\n  push:\n    paths: {a: b}\n")); err == nil {
		t.Error("paths as a mapping accepted")
	}
}
