package model

// Check says whether a workflow a package's build depends on (a
// prerequisite, e.g. the base image a Dockerfile starts FROM) is up to date
// for the commit a release would tag: ok, pending (running, or expected and
// not started yet) or failed. Adapters normalize every outcome to State, so
// the preview and the runner decide on State alone.
type Check struct {
	Workflow string `json:"workflow"`
	State    State  `json:"state"`  // ok | pending | failed
	Detail   string `json:"detail"` // short; stable for a failed check (no ids, links or times)
	URL      string `json:"url,omitempty"`
	SHA      string `json:"sha,omitempty"` // the commit the state is about
	// Expected: pending because a run is expected for SHA but none has
	// started yet (the runner gives up after ExpectTimeout).
	Expected bool `json:"-"`
}
