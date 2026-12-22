package config

import (
	"crypto/rsa"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/telperiontech/telperion/libs/go-kit/githubapp"
)

type githubFile struct {
	Owner          string `yaml:"owner"`
	AppID          int64  `yaml:"app_id"`
	PrivateKeyEnv  string `yaml:"private_key_env"`
	PrivateKeyFile string `yaml:"private_key_file"`
}

// GitHub is one account whose repos are watched, and the App that reads them.
type GitHub struct {
	Owner string // an organization or a personal account
	AppID int64
	Key   *rsa.PrivateKey
}

var validOwner = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$`)

// resolveGitHub reads the owners' entries. Two of them may name the same App.
func resolveGitHub(list []githubFile, env Env) ([]GitHub, []error) {
	var out []GitHub
	var problems []error
	seen := map[string]bool{}
	for i, f := range list {
		g, errs := f.resolve(env)
		if owner := strings.ToLower(f.Owner); owner != "" {
			if seen[owner] {
				errs = append(errs, fmt.Errorf("owner: %s is listed twice", f.Owner))
			}
			seen[owner] = true
		}
		out = append(out, g)
		for _, err := range errs {
			problems = append(problems, fmt.Errorf("github[%d]: %w", i, err))
		}
	}
	return out, problems
}

func (f githubFile) resolve(env Env) (GitHub, []error) {
	var problems []error
	if !validOwner.MatchString(f.Owner) {
		problems = append(problems, errors.New("owner: the login of the organization or personal account"))
	}
	if f.AppID <= 0 {
		problems = append(problems, errors.New("app_id: the App's number, from its settings page"))
	}
	g := GitHub{Owner: f.Owner, AppID: f.AppID}
	pem, source, err := secretRef{Key: "private_key", Env: f.PrivateKeyEnv, File: f.PrivateKeyFile}.read(env)
	if err != nil {
		return g, append(problems, err)
	}
	// Some places keep a variable on one line, with \n for its line ends.
	if g.Key, err = githubapp.ParseRSAKey([]byte(strings.ReplaceAll(pem, `\n`, "\n"))); err != nil {
		problems = append(problems, fmt.Errorf("%s: %w", source, err))
	}
	return g, problems
}
