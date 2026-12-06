package declare

import (
	"slices"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestResolveNotify(t *testing.T) {
	c, err := mustResolve(t, example).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}
	n := c.Notify
	if n == nil || n.WebURL != "https://beacon.example.com" || len(n.Alertmanagers) != 2 {
		t.Fatalf("notify = %+v", n)
	}
	home, failures := n.Alertmanagers[0], n.Alertmanagers[1]
	if home.URL != "https://alertmanager.example.com" || home.Token.Env != "AM_TOKEN" || home.Labels["receiver"] != "ntfy" ||
		home.ResolveAfter != time.Hour || !slices.Equal(home.On, runOutcomes) {
		t.Errorf("home = %+v", home)
	}
	if !slices.Equal(failures.On, []model.RunState{model.RunCancelled, model.RunFailed}) || failures.ResolveAfter != 30*time.Minute ||
		!failures.Token.IsZero() || failures.Username != "beacon" || failures.Password.File != "/run/secrets/am-password" || failures.Reports(model.RunDone) || !failures.Reports(model.RunFailed) {
		t.Errorf("failures = %+v", failures)
	}
}
