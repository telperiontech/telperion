package machines

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"
)

func offering(label string) Group {
	return Group{Name: label, Label: label, Offers: []string{"linux"}, Busy: 1, Limit: 2, Serves: []Served{{Scope: "acme", Ready: true}}}
}

func TestValidateGroups(t *testing.T) {
	if err := ValidateGroups([]Group{offering("a"), offering("b")}); err != nil {
		t.Errorf("refused: %v", err)
	}
	for word, change := range map[string]func(*Group){
		"name":           func(g *Group) { g.Name = "A b" },
		"label":          func(g *Group) { g.Label = "x\ny" },
		"taken":          func(g *Group) { g.Label = "B" },
		"offers: 1":      func(g *Group) { g.Offers = nil },
		"offers":         func(g *Group) { g.Offers = []string{"Linux"} },
		"scale sets":     func(g *Group) { g.Serves = nil },
		"scope":          func(g *Group) { g.Serves[0].Scope = "a/b/c" },
		"busy and limit": func(g *Group) { g.Busy = -1 },
	} {
		g := offering("a")
		change(&g)
		if err := (Report{Power: AC, Groups: []Group{g, offering("b")}}).Validate(); err == nil || !strings.Contains(err.Error(), word) {
			t.Errorf("%s: %v", word, err)
		}
	}
	if ValidateGroups(make([]Group, 17)) == nil {
		t.Error("17 groups are fine")
	}
}

// withGroups is a registry where a machine may only report labels that begin with its name.
func withGroups(last map[string]Last) (*Registry, *clock, *[][]string) {
	c := &clock{t: start}
	var refused [][]string
	r := New(Options{Names: []string{"laptop", "desktop"}, Last: last, Now: c.now,
		Owns:      func(machine, label string) bool { return strings.HasPrefix(label, machine) },
		OnRefused: func(machine string, labels []string) { refused = append(refused, append([]string{machine}, labels...)) }})
	return r, c, &refused
}

func TestRefusedLabels(t *testing.T) {
	r, _, refused := withGroups(nil)
	rep := Report{Power: AC, Capacity: 2, Groups: []Group{offering("laptop"), offering("desktop-gpu")}}
	for range 3 {
		r.Report("laptop", rep)
	}
	if want := [][]string{{"laptop", "desktop-gpu"}}; !reflect.DeepEqual(*refused, want) {
		t.Errorf("refused %v, want it told once", *refused)
	}
	got, _ := r.Status("laptop")
	want := []StatusGroup{{Name: "laptop", Labels: []string{"self-hosted", "laptop"}, Offers: []string{"linux"}, Busy: 1, Limit: 2, Serves: []Served{{"acme", true}}}}
	if !reflect.DeepEqual(got.Groups, want) || got.Capacity != 2 {
		t.Errorf("status = %+v", got)
	}
	if v := r.Views()[0].Groups; len(v) != 2 || v[0].Refused || !v[1].Refused {
		t.Errorf("view = %+v", v)
	}
	rep.Groups = nil
	r.Report("laptop", rep)
	rep.Groups = []Group{offering("desktop-gpu")}
	r.Report("laptop", rep)
	if len(*refused) != 2 {
		t.Errorf("told %d times, want again after it was gone", len(*refused))
	}
	// Nothing usable is not the same as an agent that does not say.
	got, _ = r.Status("laptop")
	if b, _ := json.Marshal(got); !strings.Contains(string(b), `"groups":[]`) {
		t.Errorf("status = %s", b)
	}
}

// Without the rule of the config no label may be used.
func TestGroupsNeedARule(t *testing.T) {
	r, _, _ := newTest(nil)
	r.Report("laptop", Report{Power: AC, Groups: []Group{offering("laptop")}})
	if got, _ := r.Status("laptop"); len(got.Groups) != 0 {
		t.Errorf("status = %+v", got)
	}
}

// What a machine offers is known while it is off, also after a restart; a
// machine that is not in the config any more is gone.
func TestLastReport(t *testing.T) {
	old := Last{Received: start.Add(-time.Hour), Report: Report{Power: Battery, Busy: 1, Capacity: 2, Groups: []Group{offering("laptop")}}}
	r, c, _ := withGroups(map[string]Last{"laptop": old, "removed": old})
	if got := presences(r); got != [2]Presence{Waiting, Waiting} {
		t.Errorf("an old report made it %v", got)
	}
	got, ok := r.Status("laptop")
	if !ok || got.Time != start.Add(-time.Hour).Unix() || len(got.Groups) != 1 {
		t.Errorf("status = %+v %v", got, ok)
	}
	if _, ok := r.Status("removed"); ok {
		t.Error("a machine that was removed has a status")
	}
	if _, ok := r.Status("desktop"); ok {
		t.Error("a machine that never reported has a status")
	}
	c.advance(2 * time.Minute)
	v := r.Views()[0]
	if v.Presence != Offline || v.Capacity != 0 || v.Power != "" || len(v.Groups) != 1 || v.Groups[0].Busy != 0 || v.Groups[0].Serves[0].Ready {
		t.Errorf("offline view = %+v", v)
	}
	if !r.last("laptop").Report.Groups[0].Serves[0].Ready {
		t.Error("the view changed the report")
	}
	r.Report("laptop", Report{Power: AC, Capacity: 4})
	last := r.Last()
	if len(last) != 1 || last["laptop"].Report.Capacity != 4 || !last["laptop"].Received.Equal(c.t) {
		t.Errorf("last = %+v", last)
	}
}

func (r *Registry) last(name string) Last { return r.Last()[name] }
