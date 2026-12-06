package mcp

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/api"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/observe"
	"github.com/telperiontech/telperion/apps/beacon/internal/plan"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/apps/beacon/internal/token"
	"github.com/telperiontech/telperion/libs/go-kit/ratelimit"
)

// fixture is a Beacon with one package, calm (2.0.0 tagged, releasable),
// served at /mcp.
type fixture struct {
	url string
	st  *store.Store
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	repo := catalog.Repo{GitHub: "acme/p", URL: "https://github.com/acme/p.git"}
	c := catalog.Catalog{
		Projects: []catalog.Project{{Name: "p", Repo: repo}},
		Packages: []catalog.Package{{Name: "calm", Project: "p", Tag: catalog.DefaultTag, Repo: repo,
			Release: &catalog.Release{GitHubRelease: &catalog.GitHubRelease{Notes: catalog.NotesGenerate}}}},
	}
	if err := st.WithTx(ctx, func(tx *store.Store) error { return tx.SaveCatalog(ctx, c) }); err != nil {
		t.Fatal(err)
	}
	if _, err := st.Observe(ctx, []model.Obs{{Package: "calm", Version: "2.0.0", Stage: model.Tagged, State: model.OK}}); err != nil {
		t.Fatal(err)
	}
	tokens := token.Service{Store: st}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	opts := api.Options{
		Views: api.Views{Store: st, Now: time.Now}, Store: st, Broker: &observe.Broker{},
		Plans:  plan.Env{Store: st, Platform: func(catalog.Catalog) (plan.Platform, error) { return fakePlatform{}, nil }},
		Runner: fakeRunner{}, Tokens: tokens, Log: log,
		Limits: &ratelimit.Limiter{Rate: 1000, Burst: 1000},
	}
	srv := httptest.NewServer(New(Options{API: api.AutomationRoutes(opts), Tokens: tokens, Version: "test", Log: log}))
	t.Cleanup(srv.Close)
	return fixture{url: srv.URL, st: st}
}

// connect opens an MCP session as a new token with the scopes.
func (f fixture) connect(t *testing.T, name string, scopes ...access.Scope) *sdk.ClientSession {
	t.Helper()
	secret, _, err := token.Service{Store: f.st}.Issue(context.Background(), name, access.Policy{Scopes: scopes}, nil)
	if err != nil {
		t.Fatal(err)
	}
	hc := &http.Client{Transport: bearer{secret}, Timeout: 10 * time.Second}
	c := sdk.NewClient(&sdk.Implementation{Name: "test", Version: "1"}, nil)
	s, err := c.Connect(context.Background(), &sdk.StreamableClientTransport{Endpoint: f.url, HTTPClient: hc}, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

// call calls a tool and answers its text and whether it is an error.
func call(t *testing.T, s *sdk.ClientSession, name string, args map[string]any) (string, bool) {
	t.Helper()
	res, err := s.CallTool(context.Background(), &sdk.CallToolParams{Name: name, Arguments: args})
	if err != nil {
		t.Fatalf("%s: %v", name, err)
	}
	var b strings.Builder
	for _, c := range res.Content {
		if tc, ok := c.(*sdk.TextContent); ok {
			b.WriteString(tc.Text)
		}
	}
	return b.String(), res.IsError
}

type bearer struct{ secret string }

func (b bearer) RoundTrip(r *http.Request) (*http.Response, error) {
	r = r.Clone(r.Context())
	r.Header.Set("Authorization", "Bearer "+b.secret)
	return http.DefaultTransport.RoundTrip(r)
}

type fakePlatform struct{}

func (fakePlatform) Refs(context.Context, catalog.Repo) (adapter.Refs, error) {
	return adapter.Refs{Tags: []adapter.Tag{{Name: "calm-v2.0.0"}}, Heads: map[string]string{"main": "c0ffee"}, Default: "main"}, nil
}
func (fakePlatform) Trigger(p catalog.Package) (adapter.Trigger, bool)             { return nil, p.Release != nil }
func (fakePlatform) Rerunner(catalog.Package) (adapter.Rerunner, bool)             { return nil, false }
func (fakePlatform) JobLister(catalog.Package) (adapter.JobLister, bool)           { return nil, false }
func (fakePlatform) VersionChecker(catalog.Package) (adapter.VersionChecker, bool) { return nil, false }
func (fakePlatform) LogReader(catalog.Package) (adapter.LogReader, bool)           { return nil, false }
func (fakePlatform) DeployLogReader(catalog.Package, string) (adapter.DeployLogReader, catalog.Deploy, bool) {
	return fakeDeployLogs{}, catalog.Deploy{Target: "main"}, true
}
func (fakePlatform) Deployer(catalog.Package, string) (adapter.Deployer, catalog.Deploy, bool) {
	return nil, catalog.Deploy{}, false
}
func (fakePlatform) Committer(catalog.Package) (adapter.Committer, bool)       { return nil, false }
func (fakePlatform) CommitLister(catalog.Package) (adapter.CommitLister, bool) { return nil, false }
func (fakePlatform) Prerequisite(catalog.Package) (adapter.PrerequisiteChecker, bool) {
	return nil, false
}

func (fakePlatform) ChangeLister(catalog.Package) (adapter.ChangeLister, bool) { return nil, false }

// fakeDeployLogs: a finished deployment with a coloured line and a hidden one.
type fakeDeployLogs struct{}

func (fakeDeployLogs) DeployLog(context.Context, catalog.Deploy, adapter.DeployRef) (adapter.DeployLog, error) {
	return adapter.DeployLog{Status: "failed", Done: true, Entries: []adapter.LogEntry{
		{Command: "docker pull", Output: "\x1b[31mpull access denied\x1b[0m"},
		{Output: "debug noise", Hidden: true},
	}}, nil
}

type fakeRunner struct{}

func (fakeRunner) Kick()                               {}
func (fakeRunner) Cancel(context.Context, int64) error { return nil }
func (fakeRunner) Resume(context.Context, int64) error { return nil }
