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
