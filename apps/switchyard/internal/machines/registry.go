package machines

import (
	"context"
	"reflect"
	"slices"
	"sync"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/notify"
)

// Options configure a Registry.
type Options struct {
	// Names are the machines that may report, in the order they are shown.
	Names []string
	// Past is what the history knows of them, by name.
	Past map[string]Past
	// Last are their last reports from before the server's start, by name.
	Last map[string]Last
	// Owns says whether a machine may report a group with this label (default:
	// none may). See match.Machines.Owns.
	Owns func(machine, label string) bool
	// OnRefused is called when a machine begins to report labels it may not.
	OnRefused func(machine string, labels []string)
	// OnChange is called, in order, for every change of a machine's State. It
	// must not block: reports wait for it.
	OnChange func(Change)
	// Started is the server's start (default: now), from when a silent machine
	// is given OfflineAfter to report.
	Started time.Time
	Now     func() time.Time // default time.Now
}

// Registry is the machines' last reports. It is safe for concurrent use.
type Registry struct {
	names    []string
	onChange func(Change)
	owns     func(machine, label string) bool
	refused  func(machine string, labels []string)
	started  time.Time
	now      func() time.Time

	mu       sync.RWMutex
	machines map[string]*machine
	hub      notify.Hub
}

type machine struct {
	past     Past
	report   *Report   // nil: none since the server's start
	received time.Time // of report
	last     *Last     // report, or the one from before the start; nil: never any
	refused  []string  // labels in report that it may not use
	since    time.Time // online since; zero while it is not
	shown    Presence  // as last published
}

// New returns a registry in which nobody has reported yet.
func New(o Options) *Registry {
	r := &Registry{
		names: o.Names, onChange: o.OnChange, owns: o.Owns, refused: o.OnRefused, started: o.Started, now: o.Now,
		machines: map[string]*machine{},
	}
	if r.now == nil {
		r.now = time.Now
	}
	if r.started.IsZero() {
		r.started = r.now()
	}
	if r.onChange == nil {
		r.onChange = func(Change) {}
	}
	if r.owns == nil {
		r.owns = func(string, string) bool { return false }
	}
	if r.refused == nil {
		r.refused = func(string, []string) {}
	}
	for _, name := range o.Names {
		r.machines[name] = &machine{past: o.Past[name], shown: Waiting}
		if last, ok := o.Last[name]; ok {
			r.machines[name].last = &last
		}
	}
	return r
}

// Report takes a machine's report, received now. It is false for a machine the
// registry does not have.
func (r *Registry) Report(name string, rep Report) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	m, ok := r.machines[name]
	if !ok {
		return false
	}
	now := r.now()
	r.settle(name, m, now) // it may have been silent past the limit
	before, known := m.report, m.shown == Online
	if !known {
		m.since = m.cameOnline(now)
		m.shown = Online
	}
	m.report, m.received, m.last = &rep, now, &Last{Report: rep, Received: now}
	r.judge(name, m)
	if !known || before.state() != rep.state() {
		r.onChange(Change{Machine: name, At: now, State: rep.state()})
	}
	if !known || !reflect.DeepEqual(*before, rep) {
		r.hub.Notify()
	}
	return true
}

// judge announces the labels the machine reports but may not use, when they change.
func (r *Registry) judge(name string, m *machine) {
	var refused []string
	for _, g := range m.report.Groups {
		if !r.owns(name, g.Label) {
			refused = append(refused, g.Label)
		}
	}
	if len(refused) > 0 && !slices.Equal(refused, m.refused) {
		r.refused(name, refused)
	}
	m.refused = refused
}

// cameOnline is the start of the time online that a report at now begins, or
// continues when the server itself was away for a moment only.
func (m *machine) cameOnline(now time.Time) time.Time {
	if m.report == nil && now.Sub(m.past.LastSeen) <= OfflineAfter {
		return m.past.Since
	}
	return now
}

func (r Report) state() State {
	return State{Online: true, Power: r.Power, Busy: r.Busy, Capacity: r.Capacity}
}

// presence is a machine's presence at now.
func (r *Registry) presence(m *machine, now time.Time) Presence {
	heard, silent := r.started, Waiting
	if m.report != nil {
		heard, silent = m.received, Online
	}
	if now.Sub(heard) > OfflineAfter {
		return Offline
	}
	return silent
}

// settle publishes that a machine has gone silent, dated to when its time ran
// out; coming online is published by Report.
func (r *Registry) settle(name string, m *machine, now time.Time) {
	if m.shown == Offline || r.presence(m, now) != Offline {
		return
	}
	heard := r.started
	if m.report != nil {
		heard = m.received
	}
	m.shown, m.since = Offline, time.Time{}
	r.onChange(Change{Machine: name, At: heard.Add(OfflineAfter)})
	r.hub.Notify()
}

// Settle publishes every machine that has gone silent by now.
func (r *Registry) Settle() {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := r.now()
	for _, name := range r.names {
		r.settle(name, r.machines[name], now)
	}
}

// Run settles the machines every few seconds until ctx ends.
func (r *Registry) Run(ctx context.Context) {
	t := time.NewTicker(2 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			r.Settle()
		}
	}
}

// Views are all machines, in the configured order.
func (r *Registry) Views() []View {
	r.mu.RLock()
	defer r.mu.RUnlock()
	now := r.now()
	views := make([]View, 0, len(r.names))
	for _, name := range r.names {
		views = append(views, r.view(name, r.machines[name], now))
	}
	return views
}

func (r *Registry) view(name string, m *machine, now time.Time) View {
	v := View{Name: name, Presence: r.presence(m, now), LastReport: optional(m.past.LastSeen)}
	if m.report != nil {
		v.LastReport = optional(m.received)
	}
	if v.Presence == Online {
		v.Since = optional(m.since)
		v.Power, v.Busy, v.Capacity, v.Version = m.report.Power, m.report.Busy, m.report.Capacity, m.report.Version
	}
	if m.last != nil {
		v.Groups = r.groupViews(name, m.last.Report.Groups, v.Presence == Online)
	}
	return v
}

func (r *Registry) groupViews(name string, groups []Group, online bool) []GroupView {
	var views []GroupView
	for _, g := range groups {
		if !online { // only what does not change by itself
			g.Busy = 0
			g.Serves = slices.Clone(g.Serves)
			for i := range g.Serves {
				g.Serves[i].Ready = false
			}
		}
		views = append(views, GroupView{Group: g, Refused: !r.owns(name, g.Label)})
	}
	return views
}

func optional(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	t = t.UTC()
	return &t
}

// Status is a machine's last report for runner-route, however old: its time
// tells whether the machine is up, and its groups what it offers when it is.
// It is false for a machine that never reported.
func (r *Registry) Status(name string) (Status, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	m, ok := r.machines[name]
	if !ok || m.last == nil {
		return Status{}, false
	}
	return m.last.Report.Status(m.last.Received, func(label string) bool { return r.owns(name, label) }), true
}

// Last are the machines' last reports, by name.
func (r *Registry) Last() map[string]Last {
	r.mu.RLock()
	defer r.mu.RUnlock()
	last := map[string]Last{}
	for name, m := range r.machines {
		if m.last != nil {
			last[name] = *m.last
		}
	}
	return last
}

// Subscribe returns a channel that gets a value after every visible change
// (notify.Hub).
func (r *Registry) Subscribe() (<-chan struct{}, func()) { return r.hub.Subscribe() }

// Names are the machines that may report, in the configured order.
func (r *Registry) Names() []string { return slices.Clone(r.names) }
