// Package config is the YAML config file: the machines, their runner labels
// and where their tokens are. It is read once at the start; every problem in
// it is reported at once. Secrets are never in the file, only references
// (*_env, *_file).
package config

import (
	"bytes"
	"cmp"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"regexp"
	"slices"
	"strings"

	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
	"go.yaml.in/yaml/v3"
)

// file is the config as written.
type file struct {
	Machines    map[string]machineFile `yaml:"machines"`
	HistoryDays *int                   `yaml:"history_days"`
}

type machineFile struct {
	Labels    []string `yaml:"labels"`
	Role      string   `yaml:"role"`
	TokenEnv  string   `yaml:"token_env"`
	TokenFile string   `yaml:"token_file"`
}

// Role is what a machine is for.
type Role string

// The values of Role.
const (
	Worker Role = ""       // runs jobs and reports its capacity
	Router Role = "router" // runs runner-route: no agent, no token
)

// Machine is one machine of the config.
type Machine struct {
	Name   string
	Labels []string
	Role   Role
	// Token is the hash of the machine's agent token; the zero value for a router.
	Token apitoken.Hash
}

// Config is the resolved config.
type Config struct {
	Machines    []Machine // by name
	HistoryDays int
}

// Env is where secret references are read from.
type Env struct {
	Getenv   func(string) string
	ReadFile func(string) ([]byte, error)
}

// OSEnv reads the process's environment and files.
func OSEnv() Env { return Env{Getenv: os.Getenv, ReadFile: os.ReadFile} }

const (
	defaultHistoryDays = 30
	maxHistoryDays     = 3650
	minTokenLen        = 24
)

// Machine names are part of a URL and a metric label.
var validName = regexp.MustCompile(`^[a-z0-9]([a-z0-9_-]{0,62}[a-z0-9])?$`)

// Load reads and resolves the config file at path.
func Load(path string, env Env) (Config, error) {
	b, err := env.ReadFile(path)
	if err != nil {
		return Config{}, err
	}
	return Parse(b, env)
}

// Parse resolves a config. Its error holds one line per problem.
func Parse(b []byte, env Env) (Config, error) {
	var f file
	dec := yaml.NewDecoder(bytes.NewReader(b))
	dec.KnownFields(true) // a misspelt key is a mistake, not a default
	err := dec.Decode(&f)
	var fields *yaml.TypeError
	switch {
	case errors.As(err, &fields):
		// Keys and types that do not fit; the rest is decoded and checked too.
	case errors.Is(err, io.EOF):
		err = nil // an empty file; its problems follow
	case err != nil:
		return Config{}, err // not YAML at all
	}
	c, problems := f.resolve(env)
	if fields != nil {
		for _, e := range slices.Backward(fields.Errors) {
			problems = slices.Insert(problems, 0, errors.New(e))
		}
	}
	return c, errors.Join(problems...)
}

func (f file) resolve(env Env) (Config, []error) {
	c := Config{HistoryDays: defaultHistoryDays}
	var problems []error
	if f.HistoryDays != nil {
		c.HistoryDays = *f.HistoryDays
	}
	if c.HistoryDays < 1 || c.HistoryDays > maxHistoryDays {
		problems = append(problems, fmt.Errorf("history_days: 1 to %d", maxHistoryDays))
	}
	if len(f.Machines) == 0 {
		problems = append(problems, errors.New("machines: list at least one"))
	}
	for _, name := range slices.Sorted(maps.Keys(f.Machines)) {
		m, errs := f.Machines[name].resolve(name, env)
		c.Machines = append(c.Machines, m)
		for _, err := range errs {
			problems = append(problems, fmt.Errorf("machines.%s: %w", name, err))
		}
	}
	return c, append(problems, conflicts(c.Machines)...)
}

func (m machineFile) resolve(name string, env Env) (Machine, []error) {
	var problems []error
	if !validName.MatchString(name) {
		problems = append(problems, errors.New("a name is 1 to 64 of a-z, 0-9, - and _, and begins and ends with a letter or digit"))
	}
	if len(m.Labels) == 0 {
		problems = append(problems, errors.New("labels: list the machine's runner labels"))
	}
	if slices.ContainsFunc(m.Labels, func(l string) bool { return strings.TrimSpace(l) == "" }) {
		problems = append(problems, errors.New("labels: a label is empty"))
	}
	out := Machine{Name: name, Labels: m.Labels, Role: Role(m.Role)}
	switch out.Role {
	case Worker:
		token, err := m.token(env)
		if err != nil {
			problems = append(problems, err)
		} else {
			out.Token = apitoken.HashOf(token)
		}
	case Router:
		if m.TokenEnv != "" || m.TokenFile != "" {
			problems = append(problems, errors.New("a router has no agent, so no token_env or token_file"))
		}
	default:
		problems = append(problems, fmt.Errorf("role: %q is unknown; leave it out, or %q", m.Role, Router))
	}
	return out, problems
}

// token reads the agent token the machine refers to.
func (m machineFile) token(env Env) (string, error) {
	if (m.TokenEnv == "") == (m.TokenFile == "") {
		return "", errors.New("set token_env or token_file (one of them)")
	}
	source, value := "token_env: "+m.TokenEnv, ""
	if m.TokenEnv != "" {
		value = env.Getenv(m.TokenEnv)
	} else {
		source = "token_file"
		b, err := env.ReadFile(m.TokenFile)
		if err != nil {
			return "", fmt.Errorf("%s: %w", source, err)
		}
		value = string(b)
	}
	value = strings.TrimSpace(value)
	if value == "" {
		return "", fmt.Errorf("%s is empty", source)
	}
	if len(value) < minTokenLen {
		return "", fmt.Errorf("%s: a token has at least %d characters", source, minTokenLen)
	}
	return value, nil
}

// conflicts are the pairs of machines that cannot be told apart: by a report,
// when they share a token, or by a job, when one has all labels of the other.
func conflicts(ms []Machine) []error {
	var problems []error
	for i, a := range ms {
		for _, b := range ms[i+1:] {
			if a.Token != (apitoken.Hash{}) && a.Token == b.Token {
				problems = append(problems, fmt.Errorf("machines.%s and machines.%s have the same token", a.Name, b.Name))
			}
			// The one with fewer labels is the one that may be covered.
			few, many := a, b
			if len(few.Labels) > len(many.Labels) {
				few, many = b, a
			}
			if len(few.Labels) > 0 && covers(many.Labels, few.Labels) {
				problems = append(problems, fmt.Errorf("machines.%s has all labels of machines.%s, so their jobs cannot be told apart", many.Name, few.Name))
			}
		}
	}
	return problems
}

// covers says whether labels has every one of want, ignoring case as GitHub does.
func covers(labels, want []string) bool {
	return !slices.ContainsFunc(want, func(w string) bool {
		return !slices.ContainsFunc(labels, func(l string) bool { return strings.EqualFold(l, w) })
	})
}

// Reporting are the machines that run an agent.
func (c Config) Reporting() []Machine {
	return slices.DeleteFunc(slices.Clone(c.Machines), func(m Machine) bool { return m.Role == Router })
}

// ByToken is the reporting machine a token belongs to. Every machine is
// compared, so the time taken does not tell which one matched.
func (c Config) ByToken(token string) (name string, ok bool) {
	hash := apitoken.HashOf(token)
	for _, m := range c.Reporting() {
		if m.Token.Equal(hash) {
			name = cmp.Or(name, m.Name)
		}
	}
	return name, name != ""
}
