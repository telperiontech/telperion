package declare

import (
	"maps"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// NotifyFile says where finished plan runs are reported.
type NotifyFile struct {
	WebURL       string             `yaml:"web_url,omitempty"` // Beacon's admin UI, for links to the run
	Alertmanager []AlertmanagerFile `yaml:"alertmanager,omitempty"`
}

// AlertmanagerFile is a Prometheus Alertmanager that gets an alert per
// finished run.
type AlertmanagerFile struct {
	Name         string            `yaml:"name"`
	URL          string            `yaml:"url"`
	TokenEnv     string            `yaml:"token_env,omitempty"`
	TokenFile    string            `yaml:"token_file,omitempty"`
	Username     string            `yaml:"username,omitempty"` // basic auth, with password_env or password_file
	PasswordEnv  string            `yaml:"password_env,omitempty"`
	PasswordFile string            `yaml:"password_file,omitempty"`
	On           []string          `yaml:"on,omitempty"`            // done, failed, cancelled; default all
	Labels       map[string]string `yaml:"labels,omitempty"`        // added to every alert, for routing
	ResolveAfter string            `yaml:"resolve_after,omitempty"` // how long the alert fires; default 1h
}

// DefaultResolveAfter is how long a run's alert stays firing.
const DefaultResolveAfter = time.Hour

// runOutcomes are the states a run ends in, the values of `on`, sorted.
var runOutcomes = []model.RunState{model.RunCancelled, model.RunDone, model.RunFailed}

// validLabel is Prometheus' label name syntax.
var validLabel = regexp.MustCompile(`^[a-zA-Z_][a-zA-Z0-9_]*$`)

// reservedLabels are set by Beacon on every alert.
var reservedLabels = []string{"alertname", "run", "state", "recipe", "severity"}

func (r *resolver) notify(f *NotifyFile) *catalog.Notify {
	if f == nil {
		return nil
	}
	n := &catalog.Notify{WebURL: strings.TrimSuffix(f.WebURL, "/")}
	if f.WebURL != "" {
		r.httpURL("notify.web_url", f.WebURL)
	}
	seen := map[string]bool{}
	for _, a := range f.Alertmanager {
		p := "notify.alertmanager." + a.Name
		r.name(p, a.Name)
		if seen[a.Name] {
			r.fail(p, "duplicate alertmanager name")
		}
		seen[a.Name] = true
		r.httpURL(p+".url", a.URL)
		am := catalog.Alertmanager{
			Name: a.Name, URL: strings.TrimSuffix(a.URL, "/"),
			Token:        r.secret(p+".token", a.TokenEnv, a.TokenFile, false),
			Username:     a.Username,
			Password:     r.secret(p+".password", a.PasswordEnv, a.PasswordFile, a.Username != ""),
			On:           r.outcomes(p+".on", a.On),
			Labels:       r.alertLabels(p+".labels", a.Labels),
			ResolveAfter: r.resolveAfter(p+".resolve_after", a.ResolveAfter),
		}
		r.alertmanagerAuth(p, am)
		n.Alertmanagers = append(n.Alertmanagers, am)
	}
	return n
}

// alertmanagerAuth checks that at most one kind of credentials is set, and a
// password only with a username.
func (r *resolver) alertmanagerAuth(path string, am catalog.Alertmanager) {
	switch {
	case am.Username == "" && !am.Password.IsZero():
		r.fail(path+".username", "a password needs a username")
	case am.Username != "" && !am.Token.IsZero():
		r.fail(path, "set either a token or a username and password, not both")
	}
}

func (r *resolver) outcomes(path string, on []string) []model.RunState {
	states := convert[model.RunState](on)
	if len(states) == 0 {
		return slices.Clone(runOutcomes)
	}
	for _, s := range states {
		if !slices.Contains(runOutcomes, s) {
			r.fail(path, "%q is not a run outcome (done, failed, cancelled)", s)
		}
	}
	slices.Sort(states)
	return slices.Compact(states)
}

func (r *resolver) alertLabels(path string, labels map[string]string) map[string]string {
	for _, k := range slices.Sorted(maps.Keys(labels)) {
		switch {
		case slices.Contains(reservedLabels, k):
			r.fail(path, "%q is set by Beacon (%s)", k, strings.Join(reservedLabels, ", "))
		case !validLabel.MatchString(k):
			r.fail(path, "%q is not a valid label name", k)
		}
	}
	return labels
}

func (r *resolver) resolveAfter(path, s string) time.Duration {
	if s == "" {
		return DefaultResolveAfter
	}
	d, err := time.ParseDuration(s)
	if err != nil || d < time.Minute {
		r.fail(path, "a duration of at least 1m, e.g. 1h")
	}
	return d
}

func exportNotify(n *catalog.Notify) *NotifyFile {
	if n == nil {
		return nil
	}
	f := &NotifyFile{WebURL: n.WebURL}
	for _, a := range n.Alertmanagers {
		am := AlertmanagerFile{
			Name: a.Name, URL: a.URL, TokenEnv: a.Token.Env, TokenFile: a.Token.File,
			Username: a.Username, PasswordEnv: a.Password.Env, PasswordFile: a.Password.File, Labels: a.Labels,
		}
		if !slices.Equal(a.On, runOutcomes) {
			am.On = convert[string](a.On)
		}
		if a.ResolveAfter != DefaultResolveAfter {
			am.ResolveAfter = a.ResolveAfter.String()
		}
		f.Alertmanager = append(f.Alertmanager, am)
	}
	return f
}
