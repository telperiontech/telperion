package api

import (
	"net/http"
	"os"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/declare"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// StoredConfig is the config Beacon runs with, as YAML (`beacon export`).
type StoredConfig struct {
	YAML string `json:"yaml"`
	// UIRecipes are the recipes saved in the UI: in the YAML, but not in the
	// config file.
	UIRecipes []string `json:"ui_recipes"`
}

// FileConfig is the config file (BEACON_CONFIG) as it is on disk now, and
// what applying it would change: it is applied only at start, so it can be
// ahead of the stored config.
type FileConfig struct {
	Path string `json:"path"`
	YAML string `json:"yaml"`
	// Changes is what the next start (or `beacon apply`) would change; empty
	// when the file matches the stored config.
	Changes []declare.Change `json:"changes"`
	// Error is why the file cannot be read or applied; Changes is then empty.
	Error string `json:"error,omitempty"`
}

// config answers the stored config as YAML.
func (s server) config(w http.ResponseWriter, r *http.Request) {
	out, err := s.storedConfig(r)
	s.respond(w, out, err)
}

// configDownload answers the stored config as a beacon.yaml attachment.
func (s server) configDownload(w http.ResponseWriter, r *http.Request) {
	out, err := s.storedConfig(r)
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	w.Header().Set("Content-Type", "application/yaml; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="beacon.yaml"`)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write([]byte(out.YAML))
}

func (s server) storedConfig(r *http.Request) (StoredConfig, error) {
	c, err := s.Store.LoadCatalog(r.Context())
	if err != nil {
		return StoredConfig{}, err
	}
	b, err := declare.Export(c)
	return StoredConfig{YAML: string(b), UIRecipes: s.uiRecipes(c.Recipes)}, err
}

// configFile answers the config file and its pending changes; 404 when
// BEACON_CONFIG is not set.
func (s server) configFile(w http.ResponseWriter, r *http.Request) {
	if s.ConfigFile == "" {
		writeError(w, http.StatusNotFound, "BEACON_CONFIG is not set")
		return
	}
	c, err := s.Store.LoadCatalog(r.Context())
	if err != nil {
		s.respond(w, nil, err)
		return
	}
	yaml, changes, err := s.readConfigFile(c)
	writeJSON(w, http.StatusOK, FileConfig{Path: s.ConfigFile, YAML: yaml, Changes: changes, Error: errorText(err)})
}

// readConfigFile reads the config file and what applying it over the stored
// catalog would change (the steps of `beacon apply --dry-run`).
func (s server) readConfigFile(stored catalog.Catalog) (string, []declare.Change, error) {
	b, err := os.ReadFile(s.ConfigFile)
	if err != nil {
		return "", []declare.Change{}, err
	}
	f, err := declare.Parse(b)
	if err != nil {
		return string(b), []declare.Change{}, err
	}
	next, err := f.Resolve(declare.OSEnv())
	if err != nil {
		return string(b), []declare.Change{}, err
	}
	return string(b), append([]declare.Change{}, declare.Diff(stored, next)...), nil
}

func (server) uiRecipes(recipes []model.Plan) []string {
	out := []string{}
	for _, p := range recipes {
		if !p.Managed {
			out = append(out, p.Name)
		}
	}
	return out
}

func errorText(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
