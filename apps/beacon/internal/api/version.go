package api

import "net/http"

// version answers the running binary's version (Options.Version), which the
// UI shows in its footer.
func (s server) version(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"version": s.Version})
}
