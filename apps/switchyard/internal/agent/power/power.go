// Package power reads what this machine runs on from the operating system.
// Read is implemented per system; the parsing is plain Go, tested everywhere.
package power

import "github.com/telperiontech/telperion/apps/switchyard/internal/machines"

// Shorter names for the values every reader returns.
const (
	ac      = machines.AC
	battery = machines.Battery
	unknown = machines.Unknown
)
