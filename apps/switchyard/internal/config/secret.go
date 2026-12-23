package config

import (
	"errors"
	"fmt"
	"strings"
)

// secretRef says where a secret is: in an environment variable or in a file.
type secretRef struct {
	Key       string // the config key without its ending, e.g. token
	Env, File string
}

// read resolves the reference. Its errors name the source, never the value.
func (r secretRef) read(env Env) (value, source string, err error) {
	if (r.Env == "") == (r.File == "") {
		return "", "", fmt.Errorf("set %s_env or %s_file (one of them)", r.Key, r.Key)
	}
	source = r.Key + "_env: " + r.Env
	if r.Env != "" {
		value = env.Getenv(r.Env)
	} else {
		source = r.Key + "_file"
		b, err := env.ReadFile(r.File)
		if err != nil {
			return "", source, fmt.Errorf("%s: %w", source, err)
		}
		value = string(b)
	}
	if value = strings.TrimSpace(value); value == "" {
		return "", source, errors.New(source + " is empty")
	}
	return value, source, nil
}
