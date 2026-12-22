package config

import (
	"errors"
	"os"
	"strings"
	"testing"
)

const tokenA, tokenB = "token-a-of-the-tests-0123456789", "token-b-of-the-tests-0123456789"

func testEnv() Env {
	return Env{
		Getenv: func(k string) string {
			return map[string]string{"A": tokenA, "A2": tokenA, "B": tokenB + "\n", "SHORT": "abc"}[k]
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
`), testEnv())
	if err == nil {
		t.Fatal("no error")
	}
	for _, want := range []string{
		"line 2: field github not found",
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
