package decisions

import (
	"strings"
	"testing"
)

func valid() Decision {
	return Decision{Repo: "acme/app", RunID: 7, Attempt: 1, Profile: "ci", Needs: []string{"linux"}, Target: "desktop", Group: "linux",
		Runner: []string{"self-hosted", "desktop-box"}, Decision: "queue", Reason: "all busy"}
}

func TestValidate(t *testing.T) {
	if err := valid().Validate(); err != nil {
		t.Errorf("refused: %v", err)
	}
	for word, change := range map[string]func(*Decision){
		"repo":     func(d *Decision) { d.Repo = "acme" },
		"run_id":   func(d *Decision) { d.RunID = 0 },
		"decision": func(d *Decision) { d.Decision = "maybe" },
		"needs":    func(d *Decision) { d.Needs = make([]string, 33) },
		"runner":   func(d *Decision) { d.Runner = []string{strings.Repeat("x", 101)} },
		"reason":   func(d *Decision) { d.Reason = "a\x1b[31mred" },
		"target":   func(d *Decision) { d.Target = "a\nb" },
	} {
		d := valid()
		change(&d)
		if err := d.Validate(); err == nil || !strings.Contains(err.Error(), word+": ") && !strings.Contains(err.Error(), word+" and") {
			t.Errorf("%s: %v", word, err)
		}
	}
}

func TestFind(t *testing.T) {
	var l Log
	changed, cancel := l.Subscribe()
	defer cancel()
	first, second, failed := valid(), valid(), valid()
	second.Attempt, second.Reason = 2, "it is off"
	failed.Decision, failed.Runner = "none", nil
	for _, d := range []Decision{first, second, failed} {
		l.Add(d)
	}
	select {
	case <-changed:
	default:
		t.Error("nobody heard of it")
	}
	if d, ok := l.Find("Acme/App", 7, []string{"Desktop-Box", "self-hosted"}); !ok || d.Reason != "it is off" {
		t.Errorf("found %+v %v, want the latest", d, ok)
	}
	for name, found := range map[string]bool{
		"repo":   second2(l.Find("acme/other", 7, first.Runner)),
		"run":    second2(l.Find("acme/app", 8, first.Runner)),
		"labels": second2(l.Find("acme/app", 7, []string{"self-hosted"})),
		"none":   second2(l.Find("acme/app", 7, nil)),
	} {
		if found {
			t.Errorf("found one with another %s", name)
		}
	}
	other := valid()
	other.RunID = 9
	for range kept {
		l.Add(other)
	}
	if _, ok := l.Find("acme/app", 7, first.Runner); ok || len(l.last) != kept {
		t.Errorf("%d are kept", len(l.last))
	}
}

func second2(_ Decision, ok bool) bool { return ok }
