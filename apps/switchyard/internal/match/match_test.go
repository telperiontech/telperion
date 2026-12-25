package match

import "testing"

var machines = Machines{
	{Name: "desktop", Labels: []string{"self-hosted", "linux", "desktop-box"}},
	{Name: "laptop", Labels: []string{"self-hosted", "linux", "laptop-box"}},
	{Name: "router", Labels: []string{"self-hosted", "router"}, Router: true},
	{Name: "scaleset", Labels: []string{"big-set"}},
}

func TestPlace(t *testing.T) {
	for name, c := range map[string]struct {
		job  Job
		want string
	}{
		"one machine has all labels":      {Job{Labels: []string{"self-hosted", "Desktop-Box"}, Runner: "r1", Group: "Default"}, "desktop"},
		"its own label is enough":         {Job{Labels: []string{"laptop-box"}}, "laptop"},
		"a scale set without self-hosted": {Job{Labels: []string{"big-set"}}, "scaleset"},
		"several machines":                {Job{Labels: []string{"self-hosted", "linux"}, Runner: "r1", Group: "Default"}, Unknown},
		"none of the machines":            {Job{Labels: []string{"self-hosted", "gpu"}}, Unknown},
		"another group, unknown label":    {Job{Labels: []string{"large"}, Runner: "r1", Group: "Large runners"}, Unknown},
		"hosted":                          {Job{Labels: []string{"ubuntu-latest"}, Runner: "r1", Group: "GitHub Actions"}, Hosted},
		"hosted, whatever the labels say": {Job{Labels: []string{"laptop-box"}, Runner: "r1", Group: "GitHub Actions"}, Hosted},
		"waits for a hosted runner":       {Job{Labels: []string{"ubuntu-latest"}}, Hosted},
		"skipped":                         {Job{Labels: []string{"laptop-box"}, Ended: true}, Nowhere},
		"no labels, but a runner":         {Job{Runner: "r1", Ended: true}, Unknown},
		"a runner without a group":        {Job{Labels: []string{"laptop-box"}, Runner: "r1", Ended: true}, "laptop"},
	} {
		if got := machines.Place(c.job); got != c.want {
			t.Errorf("%s: %q, want %q", name, got, c.want)
		}
	}
	if !machines.Router("router") || machines.Router("laptop") || machines.Router(Hosted) {
		t.Error("Router")
	}
}

func TestGroups(t *testing.T) {
	ms := New(machines)
	for label, want := range map[string]string{
		"desktop-box": "desktop", "desktop-box-android": "desktop", "Laptop-Box-Gpu": "laptop",
		"desktop-boxes": Unknown, "desktop-box-": Unknown, "linux-arm": Unknown, "self-hosted-x": Unknown,
	} {
		if got := ms.Place(Job{Labels: []string{"self-hosted", label}}); got != want {
			t.Errorf("a job for %s is on %q, want %q", label, got, want)
		}
	}
	for _, c := range []struct {
		machine, label string
		want           bool
	}{
		{"desktop", "desktop-box", true}, {"desktop", "desktop-box-android", true}, {"desktop", "laptop-box", false}, {"desktop", "linux", false},
		{"desktop", "linux-x", false}, {"desktop", "self-hosted", false}, {"desktop", "ubuntu-latest", false}, {"nobody", "desktop-box", false},
	} {
		if got := ms.Owns(c.machine, c.label); got != c.want {
			t.Errorf("%s owns %s: %v", c.machine, c.label, got)
		}
	}
	if found := ms.Overlaps(); len(found) != 0 {
		t.Errorf("overlaps = %+v", found)
	}
}

func TestOverlaps(t *testing.T) {
	found := New([]Machine{{Name: "a", Labels: []string{"self-hosted", "mac"}}, {Name: "b", Labels: []string{"Mac-Mini", "mac2"}}}).Overlaps()
	if want := (Overlap{Machine: "a", Label: "mac", Other: "b", Longer: "Mac-Mini"}); len(found) != 1 || found[0] != want {
		t.Errorf("overlaps = %+v, want %+v", found, want)
	}
}
