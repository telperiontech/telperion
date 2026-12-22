// Package metrics serves /metrics in the Prometheus text format (go-kit
// promtext). Its labels are machine names from the config and GitHub's
// conclusions, so they are bounded and hold nothing private: no repo, no owner.
package metrics

import (
	"net/http"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
	"github.com/telperiontech/telperion/libs/go-kit/promtext"
)

// online is the value of switchyard_machine_online. A machine the server waits
// for (shortly after its start) has no sample, so a restart raises no alert.
var online = map[machines.Presence]float64{machines.Online: 1, machines.Offline: 0}

// Handler serves GET /metrics; views reads the machines at scrape time, board
// is nil without jobs.
func Handler(version string, views func() []machines.View, board *jobs.Board) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		all := views()
		w.Header().Set("Content-Type", promtext.ContentType)
		promtext.Header(w, "switchyard_build_info", "gauge", "Server version.")
		promtext.Sample(w, "switchyard_build_info", 1, "version", version)
		promtext.Header(w, "switchyard_machine_online", "gauge", "1 while the machine reports, 0 when it stopped.")
		for _, m := range all {
			if v, known := online[m.Presence]; known {
				promtext.Sample(w, "switchyard_machine_online", v, "machine", m.Name)
			}
		}
		promtext.Header(w, "switchyard_machine_busy", "gauge", "Busy job slots of an online machine.")
		for _, m := range all {
			if m.Presence == machines.Online {
				promtext.Sample(w, "switchyard_machine_busy", float64(m.Busy), "machine", m.Name)
			}
		}
		promtext.Header(w, "switchyard_machine_capacity", "gauge", "Job slots of an online machine.")
		for _, m := range all {
			if m.Presence == machines.Online {
				promtext.Sample(w, "switchyard_machine_capacity", float64(m.Capacity), "machine", m.Name)
			}
		}
		if board != nil {
			writeJobs(w, board, time.Now())
		}
	})
}
