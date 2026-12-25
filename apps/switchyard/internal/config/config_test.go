package config

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
)

const tokenA, tokenB = "token-a-of-the-tests-0123456789", "token-b-of-the-tests-0123456789"

// testKey is a private key made for this run.
var testKey = sync.OnceValue(func() string {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		panic(err)
	}
	return string(pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)}))
})

func testEnv() Env {
	return Env{
		Getenv: func(k string) string {
			return map[string]string{"A": tokenA, "A2": tokenA, "B": tokenB + "\n", "SHORT": "abc",
				"KEY": testKey(), "KEY_LINE": strings.ReplaceAll(testKey(), "\n", `\n`)}[k]
		},
		ReadFile: func(p string) ([]byte, error) {
			if p == "/b" {
				return []byte(tokenB + "\n"), nil
			}
			return nil, errors.New("open " + p + ": no such file")
		},
	}
}

func TestParse(t *testing.T) {
	c, err := Parse([]byte(`
machines:
  laptop: { labels: [self-hosted, laptop-box], token_env: A }
  desktop: { labels: [self-hosted, desktop-box], token_file: /b }
  router: { labels: [self-hosted, router], role: router }
`), testEnv())
	if err != nil {
		t.Fatal(err)
	}
	if len(c.Machines) != 3 || c.Machines[0].Name != "desktop" || len(c.Reporting()) != 2 || c.HistoryDays != 30 {
		t.Errorf("config = %+v", c)
	}
	for token, want := range map[string]string{tokenA: "laptop", tokenB: "desktop", "": "", "nope": ""} {
		if name, ok := c.ByToken(token); name != want || ok != (want != "") {
			t.Errorf("ByToken(%q) = %q %v, want %q", token, name, ok, want)
		}
	}
}

func TestGitHub(t *testing.T) {
	const laptop = "machines: { laptop: { labels: [laptop-box], token_env: A } }\n"
	c, err := Parse([]byte(laptop+`
github:
  - { owner: acme, app_id: 7, private_key_env: KEY }
  - { owner: alice, app_id: 7, private_key_env: KEY_LINE }
`), testEnv())
	if err != nil || len(c.GitHub) != 2 || c.GitHub[1].Owner != "alice" || !c.GitHub[0].Key.Equal(c.GitHub[1].Key) {
		t.Errorf("github = %+v, %v", c.GitHub, err)
	}
	if c, err = Parse([]byte(laptop), testEnv()); err != nil || len(c.GitHub) != 0 {
		t.Errorf("without github = %+v, %v", c.GitHub, err)
	}
	_, err = Parse([]byte(laptop+`
github:
  - { owner: acme, app_id: 7, private_key_env: A }
  - { owner: Acme, private_key_env: KEY }
  - { owner: "a/b", app_id: 7 }
  - { owner: bob, app_id: 7, private_key_file: /gone }
`), testEnv())
	for _, want := range []string{
		"github[0]: private_key_env: A: not PEM",
		"github[1]: app_id:",
		"github[1]: owner: Acme is listed twice",
		"github[2]: owner: the login",
		"github[2]: set private_key_env or private_key_file",
		"github[3]: private_key_file: open /gone",
	} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("no %q in:\n%v", want, err)
		}
	}
	if strings.Contains(err.Error(), tokenA) {
		t.Errorf("a secret is in the error:\n%v", err)
	}
}

// Every mistake is in the one error.
func TestProblems(t *testing.T) {
	_, err := Parse([]byte(`
github: { app_id: 1 }
history_days: 0
machines:
  Laptop: { labels: [laptop-box], token_env: A }
  copy: { labels: [Laptop-Box, extra], token_env: A2 }
  short: { labels: [x], token_env: SHORT }
  empty: { token_env: MISSING }
  both: { labels: [""], token_env: B, token_file: /b }
  gone: { labels: [y], token_file: /gone }
  router: { labels: [z], role: router, token_env: B }
  cook: { labels: [w], role: cook }
  typo: { lables: [v], token_env: B }
  hosted: { labels: [u], token_env: B }
`), testEnv())
	if err == nil {
		t.Fatal("no error")
	}
	for _, want := range []string{
		"line 2: cannot unmarshal !!map", // one App for all, as in an early design
		`machines.hosted: "hosted" is taken`,
		"field lables not found",
		"history_days: 1 to 3650",
		"machines.Laptop: a name is",
		"machines.short: token_env: SHORT: a token has at least 24 characters",
		"machines.empty: labels: list",
		"machines.empty: token_env: MISSING is empty",
		"machines.both: labels: a label is empty",
		"machines.both: set token_env or token_file",
		"machines.gone: token_file: open /gone",
		"machines.router: a router has no agent",
		`machines.cook: role: "cook" is unknown`,
		"machines.Laptop and machines.copy have the same token",
		"machines.copy has all labels of machines.Laptop",
	} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("no %q in:\n%v", want, err)
		}
	}
	if strings.Contains(err.Error(), tokenA) || strings.Contains(err.Error(), "abc") {
		t.Errorf("a token is in the error:\n%v", err)
	}
}

func TestEmptyAndBroken(t *testing.T) {
	for in, want := range map[string]string{"": "machines: list at least one", "machines: [": "yaml:"} {
		if _, err := Parse([]byte(in), testEnv()); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("Parse(%q) = %v, want %q", in, err, want)
		}
	}
}

// TestExample keeps examples/switchyard.yaml valid.
func TestExample(t *testing.T) {
	c, err := Load("../../examples/switchyard.yaml", Env{
		Getenv:   func(k string) string { return "example-token-of-" + k + "-0123456789" },
		ReadFile: os.ReadFile,
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(c.Machines) != 3 || len(c.Reporting()) != 2 {
		t.Errorf("config = %+v", c)
	}
}

// A machine's groups are called by its own label and more, so no other machine
// may have such a label, a router neither.
func TestOverlappingLabels(t *testing.T) {
	_, err := Parse([]byte(`
machines:
  desk: { labels: [self-hosted, desktop], token_env: A }
  router: { labels: [self-hosted, Desktop-Router], role: router }
`), testEnv())
	const want = `machines.desk: its label "desktop" is the beginning of "Desktop-Router" of machines.router; the groups of desk may be called "desktop-" and more, so rename one of the two`
	if err == nil || err.Error() != want {
		t.Errorf("err = %v", err)
	}
}
