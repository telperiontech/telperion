package token

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
	"github.com/telperiontech/telperion/libs/go-kit/apitoken"
)

func setup(t *testing.T) (Service, *store.Store, *time.Time) {
	t.Helper()
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	t.Setenv("BEACON_TEST_CONFIG_TOKEN", "config-token-value")
	c := catalog.Catalog{
		Projects: []catalog.Project{{Name: "p"}},
		Packages: []catalog.Package{{Name: "js-utils", Project: "p"}},
		Tokens: []catalog.APIToken{{
			Name: "from-file", Token: catalog.SecretRef{Env: "BEACON_TEST_CONFIG_TOKEN"},
			Policy: access.Policy{Scopes: []access.Scope{access.Read}},
		}},
	}
	if err := st.WithTx(ctx, func(tx *store.Store) error { return tx.SaveCatalog(ctx, c) }); err != nil {
		t.Fatal(err)
	}
	now := time.Unix(1_800_000_000, 0)
	return Service{Store: st, Now: func() time.Time { return now }}, st, &now
}

var readOnly = access.Policy{Scopes: []access.Scope{access.Read}}

func TestIssueAndLookup(t *testing.T) {
	s, st, now := setup(t)
	ctx := context.Background()
	exp := now.Add(time.Hour)
	secret, row, err := s.Issue(ctx, "claude", access.Policy{Scopes: []access.Scope{access.Start, access.Read, access.Read}}, &exp)
	if err != nil {
		t.Fatal(err)
	}
	if !Format.Valid(secret) || row.Hint != Format.Hint(secret) {
		t.Fatalf("secret %q, hint %q", secret, row.Hint)
	}
	if len(row.Policy.Scopes) != 2 {
		t.Errorf("policy not normalized: %+v", row.Policy)
	}

	c, actor, err := s.Lookup(ctx, secret, "api")
	if err != nil || c.Name != "claude" || c.Kind != KindBeacon || !c.Policy.Has(access.Start) {
		t.Fatalf("lookup = %+v, %v", c, err)
	}
	if actor.Source != "api" || actor.Who != "token:claude" {
		t.Errorf("actor = %+v", actor)
	}
	if rows, _ := st.Tokens(ctx); rows[0].LastUsed == nil {
		t.Error("last use not recorded")
	}

	c, actor, err = s.Lookup(ctx, "config-token-value", "mcp")
	if err != nil || c.Name != "from-file" || c.Kind != KindConfig || actor.Who != "token:from-file" || actor.Source != "mcp" {
		t.Fatalf("config token = %+v %+v %v", c, actor, err)
	}

	other, _ := Format.New()
	for _, tok := range []string{other.Secret, "nonsense", ""} {
		if _, _, err := s.Lookup(ctx, tok, "api"); !errors.Is(err, apitoken.ErrUnknown) {
			t.Errorf("Lookup(%q) = %v", tok, err)
		}
	}

	*now = now.Add(2 * time.Hour)
	if _, _, err := s.Lookup(ctx, secret, "api"); !errors.Is(err, apitoken.ErrUnknown) {
		t.Errorf("expired token: %v", err)
	}
}

func TestRevoke(t *testing.T) {
	s, st, _ := setup(t)
	ctx := context.Background()
	secret, _, err := s.Issue(ctx, "bot", readOnly, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Issue(ctx, "bot", readOnly, nil); !errors.Is(err, store.ErrTokenExists) {
		t.Fatalf("second active token with the name: %v", err)
	}
	if err := st.RevokeToken(ctx, "bot"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Lookup(ctx, secret, "api"); !errors.Is(err, apitoken.ErrUnknown) {
		t.Errorf("revoked token: %v", err)
	}
	if err := st.RevokeToken(ctx, "bot"); !errors.Is(err, store.ErrNoToken) {
		t.Errorf("revoke twice: %v", err)
	}
	if _, _, err := s.Issue(ctx, "bot", readOnly, nil); err != nil {
		t.Errorf("the name is not free after revoking: %v", err)
	}
	if rows, _ := st.Tokens(ctx); len(rows) != 2 || rows[0].Revoked != nil {
		t.Errorf("tokens = %+v (active first)", rows)
	}
}

func TestIssueRefuses(t *testing.T) {
	s, _, now := setup(t)
	past := now.Add(-time.Minute)
	for name, tc := range map[string]struct {
		name    string
		policy  access.Policy
		expires *time.Time
	}{
		"bad name":        {"Claude Code", readOnly, nil},
		"config name":     {"from-file", readOnly, nil},
		"no scope":        {"x", access.Policy{}, nil},
		"unknown package": {"x", access.Policy{Scopes: []access.Scope{access.Read}, Packages: []string{"nope"}}, nil},
		"past expiry":     {"x", readOnly, &past},
	} {
		if _, _, err := s.Issue(context.Background(), tc.name, tc.policy, tc.expires); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
}
