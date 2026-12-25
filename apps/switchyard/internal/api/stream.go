package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

// pingEvery keeps proxies from closing an idle stream.
const pingEvery = 25 * time.Second

// stream is the server-sent event stream the UI keeps open. Every message is
// the whole Now: the first at once, then one after every change. So a client
// that reconnects or missed a message is right again with the next one.
func (o AdminOptions) stream(w http.ResponseWriter, r *http.Request) {
	changes, cancel := o.Registry.Subscribe()
	defer cancel()
	var jobChanges <-chan struct{} // nil, which never sends, without jobs
	if o.Jobs != nil {
		var cancel func()
		jobChanges, cancel = o.Jobs.Subscribe()
		defer cancel()
	}

	decided, stop := o.Decisions.Subscribe()
	defer stop()

	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{}) // the listener's write timeout does not apply
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	ping := time.NewTicker(pingEvery)
	defer ping.Stop()
	message := o.message()
	for {
		if _, err := fmt.Fprint(w, message); err != nil {
			return
		}
		if err := rc.Flush(); err != nil {
			return
		}
		select {
		case <-r.Context().Done():
			return
		case <-changes:
			message = o.message()
		case <-jobChanges:
			message = o.message()
		case <-decided:
			message = o.message()
		case <-ping.C:
			message = ": ping\n\n"
		}
	}
}

func (o AdminOptions) message() string {
	b, _ := json.Marshal(o.now())
	return fmt.Sprintf("data: %s\n\n", b)
}
