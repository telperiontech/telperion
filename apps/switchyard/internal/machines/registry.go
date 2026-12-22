package machines

import (
	"context"
	"slices"
	"sync"
	"time"
)

// Options configure a Registry.
type Options struct {
	// Names are the machines that may report, in the order they are shown.
	Names []string
	// Past is what the history knows of them, by name.
	Past map[string]Past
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
	started  time.Time
	now      func() time.Time

	mu       sync.RWMutex
	machines map[string]*machine
	subs     map[chan struct{}]struct{}
}

type machine struct {
	past     Past
	report   *Report   // nil: none since the server's start
	received time.Time // of report
	since    time.Time // online since; zero while it is not
	shown    Presence  // as last published
}

// New returns a registry in which nobody has reported yet.
func New(o Options) *Registry {
	r := &Registry{
		names: o.Names, onChange: o.OnChange, started: o.Started, now: o.Now,
		machines: map[string]*machine{}, subs: map[chan struct{}]struct{}{},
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
	for _, name := range o.Names {
		r.machines[name] = &machine{past: o.Past[name], shown: Waiting}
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
	m.report, m.received = &rep, now
	if !known || before.state() != rep.state() {
		r.onChange(Change{Machine: name, At: now, State: rep.state()})
	}
	if !known || *before != rep {
		r.notify()
	}
	return true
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
	r.notify()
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
	return v
}

func optional(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	t = t.UTC()
	return &t
}

// Status is a machine's last report for runner-route, however old: its time
// tells. It is false for a machine that has not reported since the start.
func (r *Registry) Status(name string) (Status, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	m, ok := r.machines[name]
	if !ok || m.report == nil {
		return Status{}, false
	}
	return Status{Time: m.received.Unix(), Power: m.report.Power, Busy: m.report.Busy, Capacity: m.report.Capacity}, true
}

// Subscribe returns a channel that gets a value after every visible change,
// and a function that ends the subscription. Changes a slow reader has not
// seen yet become one value; it reads the Views anyway.
func (r *Registry) Subscribe() (<-chan struct{}, func()) {
	ch := make(chan struct{}, 1)
	r.mu.Lock()
	r.subs[ch] = struct{}{}
	r.mu.Unlock()
	return ch, func() {
		r.mu.Lock()
		delete(r.subs, ch)
		r.mu.Unlock()
	}
}

func (r *Registry) notify() {
	for ch := range r.subs {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}

// Names are the machines that may report, in the configured order.
func (r *Registry) Names() []string { return slices.Clone(r.names) }
