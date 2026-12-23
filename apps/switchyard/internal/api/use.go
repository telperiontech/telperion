package api

import (
	"net/http"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/stats"
)

// periods are the values of ?days= of GET /api/use.
var periods = map[string]int{"1": 1, "7": 7, "30": 30}

// useReport are the numbers of the days before To.
type useReport struct {
	From time.Time `json:"from"`
	To   time.Time `json:"to"`
	// KeptFrom is how far back the history is kept. When it is after From, the
	// numbers do not cover the whole period.
	KeptFrom time.Time `json:"keptFrom"`
	stats.Report
}

// use is GET /api/use?days=1|7|30: how well the machines were used, and how
// the jobs fared, by machine and by repo.
func (o AdminOptions) use(w http.ResponseWriter, r *http.Request) {
	days, known := periods[r.URL.Query().Get("days")]
	if !known {
		writeError(w, http.StatusBadRequest, "days: 1, 7 or 30")
		return
	}
	now := time.Now().UTC().Truncate(time.Second)
	q := stats.Query{From: now.AddDate(0, 0, -days), To: now, Machines: o.Registry.Names()}
	if o.Jobs != nil {
		q.Jobs, q.Places = true, o.Jobs.Machines()
	}
	numbers, err := stats.Read(r.Context(), o.History, q)
	if err != nil {
		o.failed(w, "use not read", err)
		return
	}
	writeJSON(w, http.StatusOK, useReport{From: q.From, To: q.To, KeptFrom: now.AddDate(0, 0, -o.HistoryDays), Report: numbers})
}
