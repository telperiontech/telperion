package api

import (
	"errors"
	"net/http"

	"github.com/telperiontech/telperion/apps/beacon/internal/changelog"
)

// changelog answers a package's changelog compiled from its releases.
func (s server) changelog(w http.ResponseWriter, r *http.Request) {
	c, ok := s.compile(w, r)
	if ok {
		writeJSON(w, http.StatusOK, c)
	}
}

// changelogMarkdown answers the same changelog as one Markdown document.
func (s server) changelogMarkdown(w http.ResponseWriter, r *http.Request) {
	c, ok := s.compile(w, r)
	if !ok {
		return
	}
	w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write([]byte(c.Markdown()))
}

// compile reads the releases; false: it answered with the error.
func (s server) compile(w http.ResponseWriter, r *http.Request) (changelog.Changelog, bool) {
	c, err := s.Changelogs.Changelog(r.Context(), r.PathValue("name"))
	switch {
	case errors.Is(err, changelog.ErrUnknownPackage):
		writeError(w, http.StatusNotFound, "not found")
	case err != nil:
		s.Log.Warn("reading the releases for a changelog failed", "package", r.PathValue("name"), "err", err)
		writeError(w, http.StatusBadGateway, "cannot read the releases: "+err.Error())
	default:
		return c, true
	}
	return changelog.Changelog{}, false
}
