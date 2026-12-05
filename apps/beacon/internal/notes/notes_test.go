package notes

import (
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
)

func TestParse(t *testing.T) {
	cases := []struct {
		msg  string
		want Entry
	}{
		{"feat(elements): add SvgSymbol (#12)", Entry{Type: "feat", Scope: "elements", Subject: "add SvgSymbol", PR: 12}},
		{"fix: a bug", Entry{Type: "fix", Subject: "a bug"}},
		{"refactor(js-utils)!: drop the old API", Entry{Type: "refactor", Scope: "js-utils", Subject: "drop the old API", Breaking: true}},
		{"Feat: capitalised\r\n\r\nBREAKING CHANGE: it breaks", Entry{Type: "feat", Subject: "capitalised", Breaking: true}},
		{"Update the README", Entry{Subject: "Update the README"}},
	}
	for _, c := range cases {
		got, ok := Parse(adapter.Commit{Message: c.msg})
		if !ok || got != c.want {
			t.Errorf("Parse(%q) = %+v %v, want %+v", c.msg, got, ok, c.want)
		}
	}
	if _, ok := Parse(adapter.Commit{Message: "Merge pull request #3 from x/y\n\nfeat: z"}); ok {
		t.Error("a merge commit is in the notes")
	}
}

func TestMarkdown(t *testing.T) {
	r := Release{
		Tag: "js-utils-v1.1.0", PreviousTag: "js-utils-v1.0.0", Path: "libs/js-utils",
		CommitRange: adapter.CommitRange{
			WebURL: "https://github.example.com/acme/libs",
			Commits: []adapter.Commit{
				{SHA: "1111111aaaa", Message: "chore: tidy up"},
				{SHA: "2222222bbbb", Message: "fix(js-utils): a fix (#5)"},
				{SHA: "3333333cccc", Message: "feat!: a breaking feature"},
				{SHA: "4444444dddd", Message: "feat: a feature"},
				{SHA: "5555555eeee", Message: "Merge branch 'main' into x"},
			},
		},
	}
	want := "### Breaking changes\n\n" +
		"- a breaking feature ([3333333](https://github.example.com/acme/libs/commit/3333333cccc))\n\n" +
		"### Features\n\n" +
		"- a feature ([4444444](https://github.example.com/acme/libs/commit/4444444dddd))\n\n" +
		"### Bug fixes\n\n" +
		"- **js-utils:** a fix ([#5](https://github.example.com/acme/libs/pull/5)) ([2222222](https://github.example.com/acme/libs/commit/2222222bbbb))\n\n" +
		"### Other changes\n\n" +
		"- tidy up ([1111111](https://github.example.com/acme/libs/commit/1111111aaaa))\n\n" +
		"**Full diff:** [js-utils-v1.0.0...js-utils-v1.1.0](https://github.example.com/acme/libs/compare/js-utils-v1.0.0...js-utils-v1.1.0)" +
		" · [history of `libs/js-utils`](https://github.example.com/acme/libs/commits/js-utils-v1.1.0/libs/js-utils)\n"
	if got := r.Markdown(); got != want {
		t.Errorf("Markdown =\n%s\nwant\n%s", got, want)
	}
}

func TestMarkdownWithoutChanges(t *testing.T) {
	r := Release{Tag: "v0.1.0", CommitRange: adapter.CommitRange{WebURL: "https://github.example.com/acme/app", Partial: true}}
	want := "No changes.\n\n" +
		"_These are the newest changes only; the full diff has them all._\n\n" +
		"**Full diff:** [history](https://github.example.com/acme/app/commits/v0.1.0)\n"
	if got := r.Markdown(); got != want {
		t.Errorf("Markdown =\n%s\nwant\n%s", got, want)
	}
}

func TestCommitsOfOtherPackagesAreLeftOut(t *testing.T) {
	r := Release{
		Tag: "messenger-v1.0.1", PreviousTag: "messenger-v1.0.0", Path: "libs/messenger",
		Package: "messenger", Others: []string{"ts-utils", "js-utils", "Beacon"},
		CommitRange: adapter.CommitRange{
			WebURL: "https://github.example.com/acme/libs",
			Commits: []adapter.Commit{
				{SHA: "1111111aaaa", Message: "fix(messenger): keep the listeners"},
				{SHA: "2222222bbbb", Message: "fix(ts-utils): export a subpath"},
				{SHA: "3333333cccc", Message: "refactor(js-utils, messenger): share the abort helpers"},
				{SHA: "4444444dddd", Message: "feat(beacon, docs)!: a breaking change elsewhere"},
				{SHA: "5555555eeee", Message: "chore(deps): bump"},
				{SHA: "6666666ffff", Message: "chore: rename across the repo"},
			},
		},
	}
	got := r.Markdown()
	for _, want := range []string{
		"- keep the listeners (",
		"- **js-utils, messenger:** share the abort helpers (",
		"- **deps:** bump (",
		"- rename across the repo (",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("notes have no %q:\n%s", want, got)
		}
	}
	for _, other := range []string{"export a subpath", "a breaking change elsewhere", "Breaking changes"} {
		if strings.Contains(got, other) {
			t.Errorf("notes have %q of another package:\n%s", other, got)
		}
	}
}

func TestOnlyCommitsOfOtherPackages(t *testing.T) {
	r := Release{
		Tag: "messenger-v1.0.1", Path: "libs/messenger", Package: "messenger", Others: []string{"ts-utils"},
		CommitRange: adapter.CommitRange{
			WebURL:  "https://github.example.com/acme/libs",
			Commits: []adapter.Commit{{SHA: "2222222bbbb", Message: "fix(ts-utils): export a subpath"}},
		},
	}
	if got := r.Markdown(); !strings.HasPrefix(got, "No changes of its own; the commits in `libs/messenger` are other packages'.\n\n") {
		t.Errorf("Markdown =\n%s", got)
	}
	if got := r.OnlyTheirs(); len(got) != 1 || got[0].SHA != "2222222bbbb" {
		t.Errorf("OnlyTheirs = %+v, want the ts-utils commit", got)
	}

	r.Commits = append(r.Commits, adapter.Commit{SHA: "3333333cccc", Message: "fix(messenger): a fix of its own"})
	if got := r.OnlyTheirs(); got != nil {
		t.Errorf("OnlyTheirs with a commit of its own = %+v", got)
	}
	r.Commits = nil
	if got := r.OnlyTheirs(); got != nil {
		t.Errorf("OnlyTheirs with no commits = %+v", got)
	}
}
