package githubworkflow

import (
	"context"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
)

// maxFiles is how many changed files a compare lists at most; a list that
// long may be cut, so it counts as touching every path.
const maxFiles = 300

// comparison is base...head: how head relates to base, the commits after
// base (up to 250) and the files they change.
type comparison struct {
	Status  string `json:"status"` // identical | ahead | behind | diverged
	Commits []struct {
		SHA string `json:"sha"`
	} `json:"commits"`
	Files []struct {
		Filename string `json:"filename"`
	} `json:"files"`
}

// compare reads base...head once: it never changes for two commits.
func (c *Checker) compare(ctx context.Context, repo, base, head string) (comparison, error) {
	path := "/compare/" + base + "..." + head
	return c.comparisons.get(repo+" "+path, func() (comparison, error) {
		var out comparison
		err := c.API.Do(ctx, githubapi.Call{Repo: repo, Path: path}, &out)
		return out, err
	})
}

// touches reports whether the changes touch a path the push filter starts
// the workflow for.
func (cmp comparison) touches(f pushFilter) bool {
	names := make([]string, 0, len(cmp.Files))
	for _, file := range cmp.Files {
		names = append(names, file.Filename)
	}
	return len(names) >= maxFiles || f.paths.passesAny(names)
}

// commits are the commits after base, and head.
func (cmp comparison) commits(head string) map[string]bool {
	out := map[string]bool{head: true}
	for _, c := range cmp.Commits {
		out[c.SHA] = true
	}
	return out
}
