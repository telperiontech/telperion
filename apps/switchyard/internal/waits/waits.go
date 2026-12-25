// Package waits works out why a queued job has no runner yet, from what its
// machine reports.
package waits

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
)

// Reason is why a job waits.
type Reason struct {
	Text string `json:"text"`
	// LastReport is when an offline machine last reported; nil when it is not
	// offline, or never did.
	LastReport *time.Time `json:"lastReport,omitempty"`
}

// Why finds the reason; nil when there is room, so that GitHub is about to
// start the job, or when nothing is known.
func Why(j jobs.Placed, all []machines.View) *Reason {
	if j.Place == match.Unknown {
		return unknown(j, all)
	}
	i := slices.IndexFunc(all, func(v machines.View) bool { return v.Name == j.Place })
	if i < 0 || all[i].Presence == machines.Waiting {
		return nil
	}
	m := all[i]
	group, found := groupOf(j, m)
	say := func(format string, args ...any) *Reason { return &Reason{Text: fmt.Sprintf(format, args...)} }
	switch {
	case len(m.Groups) > 0 && !found:
		return say("No group of %s has the labels %s", m.Name, strings.Join(j.Labels, ", "))
	case m.Presence == machines.Offline:
		return &Reason{Text: m.Name + " is offline", LastReport: m.LastReport}
	case m.Capacity == 0:
		return say("The autoscaler on %s does not answer, or allows no jobs", m.Name)
	case found && !ready(group, j.Repo):
		return say("%s of %s is not ready for %s", group.Name, m.Name, j.Repo)
	case found && group.Limit > 0 && group.Busy >= group.Limit:
		return say("All %d %s slots of %s are busy", group.Limit, group.Name, m.Name)
	case m.Busy >= m.Capacity:
		return say("All %d slots of %s are busy", m.Capacity, m.Name)
	}
	return nil
}

// unknown is the reason of a job that belongs to no machine: often one with a
// label that a machine reports but may not.
func unknown(j jobs.Placed, all []machines.View) *Reason {
	for _, m := range all {
		if g, found := groupOf(j, m); found && g.Refused {
			return &Reason{Text: fmt.Sprintf("%s reports the label %s, which is not its own", m.Name, g.Label)}
		}
	}
	return &Reason{Text: "Its labels fit none of the machines, or more than one"}
}

// groupOf is the machine's group whose runners have all of the job's labels.
func groupOf(j jobs.Placed, m machines.View) (machines.GroupView, bool) {
	for _, g := range m.Groups {
		if match.Covers([]string{"self-hosted", g.Label}, j.Labels) {
			return g, true
		}
	}
	return machines.GroupView{}, false
}

// ready says whether the group can take a job of repo now.
func ready(g machines.GroupView, repo string) bool {
	owner, _, _ := strings.Cut(repo, "/")
	return slices.ContainsFunc(g.Serves, func(s machines.Served) bool {
		return s.Ready && (strings.EqualFold(s.Scope, repo) || strings.EqualFold(s.Scope, owner))
	})
}
