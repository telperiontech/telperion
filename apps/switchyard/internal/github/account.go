// Package github reads one GitHub account's repos, workflow runs and jobs as a
// read-only GitHub App (go-kit githubapp): Actions and Metadata, nothing else.
package github

import (
	"context"
	"crypto/rsa"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/githubapp"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// DefaultURL is GitHub's API.
const DefaultURL = "https://api.github.com"

// timeout is for one request. A failing repo holds up the others of its
// account for at most this long.
const timeout = 20 * time.Second

// NewAPI returns the API that all accounts share.
func NewAPI(url, version string) githubapp.API {
	return githubapp.API{Client: httpclient.New("switchyard/"+version, timeout), URL: strings.TrimSuffix(url, "/")}
}

// Account is an organization or a personal account the App is installed on.
// It is used by one goroutine at a time.
type Account struct {
	Owner string

	api     githubapp.API
	appID   int64
	key     *rsa.PrivateKey
	app     *githubapp.App
	install int64 // 0 until Repos found it
}

// NewAccount returns the account of owner, read as the App appID.
func NewAccount(api githubapp.API, owner string, appID int64, key *rsa.PrivateKey) *Account {
	return &Account{Owner: owner, api: api, appID: appID, key: key, app: githubapp.New(api, appID, key)}
}

// ErrNoAccess is matched by the errors of Repos that say GitHub answered, and
// that there is nothing this App may read.
var ErrNoAccess = errors.New("no access")

type noAccess string

func (e noAccess) Error() string        { return string(e) }
func (e noAccess) Is(target error) bool { return target == ErrNoAccess }

// scope is all a token is ever asked for, even when the App was granted more.
var scope = githubapp.Scope{Permissions: map[string]string{"metadata": "read", "actions": "read"}}

// Repo is a repo the App may read.
type Repo struct {
	ID   int64
	Name string // owner/name
}

// Repos lists the repos to watch: those the App's installation on this account
// covers, without archived ones, which run nothing. Installations on other
// accounts are not looked at: a public App can be installed by anyone.
func (a *Account) Repos(ctx context.Context) ([]Repo, error) {
	all, err := a.app.Installations(ctx)
	if err != nil {
		if httpclient.IsStatus(err, http.StatusUnauthorized, http.StatusNotFound) {
			return nil, fmt.Errorf("GitHub does not accept App %d with this private key: %w", a.appID, err)
		}
		return nil, err
	}
	if a.install, err = a.installation(all); err != nil {
		return nil, err
	}
	list, err := a.app.Repositories(ctx, a.install)
	if err != nil {
		return nil, err
	}
	var repos []Repo
	for _, r := range list {
		if !r.Archived {
			repos = append(repos, Repo{ID: r.ID, Name: r.FullName})
		}
	}
	return repos, nil
}

func (a *Account) installation(all []githubapp.Installation) (int64, error) {
	for _, i := range all {
		if !strings.EqualFold(i.Account.Login, a.Owner) {
			continue
		}
		if i.SuspendedAt != nil {
			return 0, noAccess(fmt.Sprintf("The App's installation on %s is suspended.", a.Owner))
		}
		if i.Permissions["actions"] == "" {
			return 0, noAccess(fmt.Sprintf("The App's installation on %s has no read access to Actions.", a.Owner))
		}
		return i.ID, nil
	}
	return 0, noAccess(fmt.Sprintf("The App is not installed on %s.", a.Owner))
}

// Budget is how much of the installation's rate limit is left: the factor for
// poll intervals, and when to go on if nothing is.
func (a *Account) Budget(now time.Time) (factor float64, notBefore time.Time) {
	return a.api.Client.Budget(githubapp.InstallationBudget(a.install)).Stretch(now)
}

// Reset forgets the tokens. After GitHub refused one, a new one may work: a
// token is of no use once its installation was suspended or removed.
func (a *Account) Reset() { a.app = githubapp.New(a.api, a.appID, a.key) }

// get reads path with a token of the installation. A conditional request that
// finds nothing new gives httpclient.ErrNotModified.
func (a *Account) get(ctx context.Context, path string, conditional bool, out any) error {
	tok, err := a.app.Token(ctx, a.install, scope)
	if err != nil {
		return err
	}
	c := githubapp.Call{Path: path, Token: tok, BudgetKey: githubapp.InstallationBudget(a.install)}
	if conditional {
		c.ETagKey = path
	}
	return a.api.Do(ctx, c, out)
}

// Forget makes the next conditional read of these paths a full one: what they
// answered was not kept.
func (a *Account) Forget(paths ...string) {
	for _, p := range paths {
		a.api.Client.ForgetETag(p)
	}
}
