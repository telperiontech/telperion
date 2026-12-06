package catalog

import (
	"slices"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// Notify is where Beacon reports finished plan runs.
type Notify struct {
	// WebURL is Beacon's admin UI as people open it; a notification links to
	// the run's page there. Unset: notifications carry no link.
	WebURL        string         `json:"webUrl,omitempty"`
	Alertmanagers []Alertmanager `json:"alertmanagers,omitempty"`
}

// Alertmanager is a Prometheus Alertmanager that gets one alert per finished
// run (POST /api/v2/alerts); its routes and receivers deliver it (e.g. to
// ntfy).
type Alertmanager struct {
	Name  string    `json:"name"`
	URL   string    `json:"url"`            // the Alertmanager's base URL, without /api/v2
	Token SecretRef `json:"token,omitzero"` // optional bearer token (a proxy in front)
	// Username and Password are optional basic auth (a proxy in front);
	// not with Token.
	Username string           `json:"username,omitempty"`
	Password SecretRef        `json:"password,omitzero"`
	On       []model.RunState `json:"on"` // the run outcomes reported; default done, failed, cancelled
	// Labels are added to every alert, for routing (e.g. receiver: ntfy).
	Labels map[string]string `json:"labels,omitempty"`
	// ResolveAfter is how long an alert stays firing (its endsAt); it must
	// outlast the route's group_wait. Default 1h.
	ResolveAfter time.Duration `json:"resolveAfter"`
}

// Reports says whether a run that ended in state is sent there.
func (a Alertmanager) Reports(state model.RunState) bool { return slices.Contains(a.On, state) }
