package githubworkflow

import (
	"context"
	"fmt"
	"sync"

	"go.yaml.in/yaml/v3"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubcontents"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
)

// pushFilter is when a workflow runs on a push to a branch: its on.push
// trigger, normalized from every form GitHub accepts (on: push, on: [push],
// on: {push: …}). A workflow without a push trigger never runs on one.
type pushFilter struct {
	push     bool
	tagsOnly bool // tags filters and no branch filters: branch pushes do not start it
	branches pathFilter
	paths    pathFilter
}

// pushOn is on.push's mapping form.
type pushOn struct {
	Branches       []string `yaml:"branches"`
	BranchesIgnore []string `yaml:"branches-ignore"`
	Tags           []string `yaml:"tags"`
	TagsIgnore     []string `yaml:"tags-ignore"`
	Paths          []string `yaml:"paths"`
	PathsIgnore    []string `yaml:"paths-ignore"`
}

// parseTrigger reads a workflow file's push trigger.
func parseTrigger(content []byte) (pushFilter, error) {
	var wf struct {
		On yaml.Node `yaml:"on"`
	}
	if err := yaml.Unmarshal(content, &wf); err != nil {
		return pushFilter{}, err
	}
	node, found := pushNode(&wf.On)
	var on pushOn
	if node != nil {
		if err := node.Decode(&on); err != nil {
			return pushFilter{}, fmt.Errorf("on.push: %w", err)
		}
	}
	branches := on.Branches != nil || on.BranchesIgnore != nil
	return pushFilter{
		push:     found,
		tagsOnly: !branches && (on.Tags != nil || on.TagsIgnore != nil),
		branches: or(newPathFilter(on.Branches, false), newPathFilter(on.BranchesIgnore, true)),
		paths:    or(newPathFilter(on.Paths, false), newPathFilter(on.PathsIgnore, true)),
	}, nil
}

// pushNode finds push in on: a scalar, an item of a list, or a key of a
// mapping (whose value, when a mapping, holds the filters).
func pushNode(on *yaml.Node) (*yaml.Node, bool) {
	switch on.Kind {
	case yaml.ScalarNode:
		return nil, on.Value == "push"
	case yaml.SequenceNode:
		for _, n := range on.Content {
			if n.Value == "push" {
				return nil, true
			}
		}
	case yaml.MappingNode:
		for i := 0; i+1 < len(on.Content); i += 2 {
			if on.Content[i].Value == "push" {
				return mappingOrNil(on.Content[i+1]), true
			}
		}
	}
	return nil, false
}

func mappingOrNil(n *yaml.Node) *yaml.Node {
	if n.Kind != yaml.MappingNode {
		return nil
	}
	return n
}

// or is the filter that is set (GitHub allows a list or its -ignore form,
// not both).
func or(a, b pathFilter) pathFilter {
	if a.set {
		return a
	}
	return b
}

// runsOn reports whether a push to branch starts the workflow (paths aside).
func (f pushFilter) runsOn(branch string) bool {
	return f.push && !f.tagsOnly && f.branches.passes(branch)
}

// triggers keeps the push filters read, per workflow file at a commit (its
// content there never changes).
type triggers struct {
	files githubcontents.Committer
	mu    sync.Mutex
	seen  map[string]pushFilter
}

// at reads the workflow's push filter at commit.
func (t *triggers) at(ctx context.Context, repo catalog.Repo, workflow, commit string) (pushFilter, error) {
	key := repo.GitHub + "\x00" + workflow + "\x00" + commit
	t.mu.Lock()
	f, ok := t.seen[key]
	t.mu.Unlock()
	if ok {
		return f, nil
	}
	file, err := t.files.ReadFile(ctx, repo, commit, ".github/workflows/"+workflow)
	if err != nil {
		return pushFilter{}, err
	}
	if f, err = parseTrigger(file.Content); err != nil {
		return pushFilter{}, fmt.Errorf("%s: %w", workflow, err)
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.seen == nil || len(t.seen) >= cacheSize {
		t.seen = map[string]pushFilter{}
	}
	t.seen[key] = f
	return f, nil
}
