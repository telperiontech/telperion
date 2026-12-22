package main

import (
	"strings"
	"testing"
)

func TestReadSettings(t *testing.T) {
	env := map[string]string{"SWITCHYARD_ADMIN_PASSWORD": "long enough password", "SWITCHYARD_DEMO": "true"}
	s, err := readSettings(func(k string) string { return env[k] })
	if err != nil || !s.Demo || s.AgentsAddr != ":7800" || s.AdminAddr != ":7801" || s.InternalAddr != ":7802" {
		t.Errorf("settings = %+v, %v", s, err)
	}
	env = map[string]string{"SWITCHYARD_ADMIN_PASSWORD": "short", "SWITCHYARD_DEMO": "maybe", "SWITCHYARD_LOG_LEVEL": "loud"}
	_, err = readSettings(func(k string) string { return env[k] })
	for name := range env {
		if err == nil || !strings.Contains(err.Error(), name) {
			t.Errorf("no word of %s in %v", name, err)
		}
	}
}
