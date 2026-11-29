package notes

import (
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
