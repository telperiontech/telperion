package agent

import (
	"errors"
	"fmt"
	"net/url"

	"github.com/telperiontech/telperion/libs/go-kit/envx"
)

// Settings are the agent's environment variables.
type Settings struct {
	URL          string // SWITCHYARD_URL
	Token        string // SWITCHYARD_AGENT_TOKEN[_FILE]
	RunscalerURL string // SWITCHYARD_RUNSCALER_URL
}

// ReadSettings reads the environment, naming every problem at once.
func ReadSettings(getenv func(string) string) (Settings, error) {
	var errs []error
	address := func(name, what string) string {
		v := envx.Or(getenv, name, "")
		u, err := url.Parse(v)
		if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
			errs = append(errs, fmt.Errorf("%s: set %s, an http(s) URL", name, what))
		}
		return v
	}
	s := Settings{
		URL:          address("SWITCHYARD_URL", "the server's agent address"),
		RunscalerURL: address("SWITCHYARD_RUNSCALER_URL", "runscaler's /healthz"),
	}
	token, err := envx.Secret(getenv, "SWITCHYARD_AGENT_TOKEN")
	switch {
	case err != nil:
		errs = append(errs, err)
	case token == "":
		errs = append(errs, errors.New("SWITCHYARD_AGENT_TOKEN (or _FILE): set this machine's token"))
	}
	s.Token = token
	return s, errors.Join(errs...)
}
