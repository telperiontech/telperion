// Package machines keeps what the machines last reported, in memory: who is
// online, on which power, and how full. The status answers for runner-route
// come from here, so they never wait for the database.
package machines

import (
	"errors"
	"fmt"
	"time"
)

// Power is what a machine runs on.
type Power string

// The values of Power. Unknown means the agent could not read it, which must
// not pass for AC: a routing rule like `.power == "ac"` then skips the machine.
const (
	AC      Power = "ac"
	Battery Power = "battery"
	Unknown Power = "unknown"
)

// Report is what an agent posts: the machine's power, and the job slots of its
// autoscaler (0 of 0 when that does not answer).
type Report struct {
	Power    Power  `json:"power"`
	Busy     int    `json:"busy"`
	Capacity int    `json:"capacity"`
	Version  string `json:"version"`
	// Groups are what the machine offers; nil when its agent does not say.
	Groups []Group `json:"groups,omitempty"`
}

// maxSlots and maxVersion bound what a report may claim.
const (
	maxSlots   = 10_000
	maxVersion = 64
)

// Validate names every problem of a report.
func (r Report) Validate() error {
	var errs []error
	if r.Power != AC && r.Power != Battery && r.Power != Unknown {
		errs = append(errs, fmt.Errorf("power: %q, %q or %q", AC, Battery, Unknown))
	}
	if r.Busy < 0 || r.Busy > maxSlots {
		errs = append(errs, fmt.Errorf("busy: 0 to %d", maxSlots))
	}
	if r.Capacity < 0 || r.Capacity > maxSlots {
		errs = append(errs, fmt.Errorf("capacity: 0 to %d", maxSlots))
	}
	if len(r.Version) > maxVersion {
		errs = append(errs, fmt.Errorf("version: at most %d bytes", maxVersion))
	}
	errs = append(errs, ValidateGroups(r.Groups))
	return errors.Join(errs...)
}

// Presence says whether a machine is there.
type Presence string

// The values of Presence. A machine is Waiting only shortly after the server's
// start, until it reports or OfflineAfter has passed: the server cannot know
// yet, and must neither record nor alert that the machine is gone.
const (
	Online  Presence = "online"
	Offline Presence = "offline"
	Waiting Presence = "waiting"
)

// OfflineAfter is how long a machine stays online without a report.
const OfflineAfter = time.Minute

// View is one machine as the UI and the metrics show it.
type View struct {
	Name     string   `json:"name"`
	Presence Presence `json:"presence"`
	// Since is when the machine came online; nil unless it is.
	Since *time.Time `json:"since,omitempty"`
	// LastReport is nil for a machine that never reported.
	LastReport *time.Time `json:"lastReport,omitempty"`
	// The last report; only while online.
	Power    Power  `json:"power,omitempty"`
	Busy     int    `json:"busy"`
	Capacity int    `json:"capacity"`
	Version  string `json:"version,omitempty"`
	// Groups are what it offers, or last offered when it is not online: then
	// nothing about them is busy or ready.
	Groups []GroupView `json:"groups,omitempty"`
}

// Last is a machine's last report, which outlives the server.
type Last struct {
	Report   Report
	Received time.Time
}

// State is the part of a machine the history keeps.
type State struct {
	Online   bool
	Power    Power
	Busy     int
	Capacity int
}

// Change is a machine's new state from At on.
type Change struct {
	Machine string
	At      time.Time
	State   State
}

// Past is what the history knows of a machine from before the server's start.
type Past struct {
	Since    time.Time // start of its last time online
	LastSeen time.Time // end of it
}
