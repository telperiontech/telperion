// Package audit names the sources of frp-gate's admin actions. Who acts is
// carried through the context by go-kit's audit package, re-exported here so
// callers need one import.
package audit

import kit "github.com/telperiontech/telperion/libs/go-kit/audit"

// Sources of admin actions.
const (
	SourceUI    = "ui"
	SourceAPI   = "api"
	SourceApply = "apply" // frp-gate apply
	SourceStart = "start" // FRP_GATE_CONFIG / FRP_GATE_INSTANCE_KEY at start-up
)

// Actor is who performs an action: a source and a description such as the
// remote address or the config file path. Never a secret.
type Actor = kit.Actor

var (
	// WithActor returns a context carrying the actor.
	WithActor = kit.WithActor
	// From returns the actor of a context (Source "unknown" if none was set).
	From = kit.From
)
