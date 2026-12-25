package waits

import (
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

func group(label string, busy, limit int, ready bool) machines.GroupView {
	return machines.GroupView{Group: machines.Group{Name: label, Label: "desktop-" + label, Busy: busy, Limit: limit,
		Serves: []machines.Served{{Scope: "acme", Ready: ready}, {Scope: "alice/app", Ready: true}}}}
}

func TestWhy(t *testing.T) {
	seen := time.Unix(1000, 0)
	view := func(presence machines.Presence, busy, capacity int, groups ...machines.GroupView) machines.View {
		v := machines.View{Name: "desktop", Presence: presence, Busy: busy, Capacity: capacity, Groups: groups}
		if presence == machines.Offline {
			v.LastReport = &seen
		}
		return v
	}
	refused := group("gpu", 0, 0, true)
	refused.Refused = true
	const place = "desktop"
	for name, c := range map[string]struct {
		view               machines.View
		place, label, repo string
		want               string
	}{
		"room":                     {view(machines.Online, 1, 8, group("linux", 1, 8, true)), place, "linux", "acme/app", ""},
		"room, without groups":     {view(machines.Online, 1, 8), place, "linux", "acme/app", ""},
		"offline":                  {view(machines.Offline, 0, 0, group("linux", 0, 8, false)), place, "linux", "acme/app", "desktop is offline"},
		"offline, without groups":  {view(machines.Offline, 0, 0), place, "linux", "acme/app", "desktop is offline"},
		"the server just started":  {view(machines.Waiting, 0, 0, group("linux", 0, 8, false)), place, "linux", "acme/app", ""},
		"no such group":            {view(machines.Online, 0, 8, group("linux", 0, 8, true)), place, "androd", "acme/app", "No group of desktop has the labels self-hosted, desktop-androd"},
		"the autoscaler is silent": {view(machines.Online, 0, 0, group("linux", 0, 8, false)), place, "linux", "acme/app", "The autoscaler on desktop does not answer, or allows no jobs"},
		"not ready":                {view(machines.Online, 0, 8, group("linux", 0, 8, false)), place, "linux", "acme/app", "linux of desktop is not ready for acme/app"},
		"ready for the repo":       {view(machines.Online, 0, 8, group("linux", 0, 8, false)), place, "linux", "Alice/app", ""},
		"not for this owner":       {view(machines.Online, 0, 8, group("linux", 0, 8, true)), place, "linux", "bob/app", "linux of desktop is not ready for bob/app"},
		"the group is full":        {view(machines.Online, 2, 8, group("android", 2, 2, true)), place, "android", "acme/app", "All 2 android slots of desktop are busy"},
		"the machine is full":      {view(machines.Online, 8, 8, group("android", 0, 2, true)), place, "android", "acme/app", "All 8 slots of desktop are busy"},
		"full, without groups":     {view(machines.Online, 9, 8), place, "linux", "acme/app", "All 8 slots of desktop are busy"},
		"a refused label":          {view(machines.Online, 0, 8, refused), match.Unknown, "gpu", "acme/app", "desktop reports the label desktop-gpu, which is not its own"},
		"no machine":               {view(machines.Online, 0, 8), match.Unknown, "gpu", "acme/app", "Its labels fit none of the machines, or more than one"},
		"hosted":                   {view(machines.Online, 0, 8), match.Hosted, "gpu", "acme/app", ""},
	} {
		job := jobs.Placed{Place: c.place, Job: jobs.Job{Repo: c.repo, Labels: []string{"self-hosted", "desktop-" + c.label}}}
		got := Why(job, []machines.View{{Name: "laptop"}, c.view})
		if text := (Reason{Text: c.want}); got == nil && c.want != "" || got != nil && got.Text != text.Text {
			t.Errorf("%s: %+v, want %q", name, got, c.want)
		}
		if got != nil && (got.LastReport != nil) != (c.view.Presence == machines.Offline) {
			t.Errorf("%s: last report %v", name, got.LastReport)
		}
	}
}
