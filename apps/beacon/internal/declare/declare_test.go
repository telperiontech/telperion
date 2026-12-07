package declare

import (
	"context"
	"errors"
	"io/fs"
	"strings"
	"testing"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
	"github.com/telperiontech/telperion/apps/beacon/internal/store"
)

const example = `
github:
  app_id: 123456
  private_key_file: /run/secrets/app.pem
  webhook_secret_env: HOOK_SECRET

targets:
  coolify-main:
    coolify: { url: https://coolify.example.com, token_env: COOLIFY_TOKEN }

cdevents:
  sources:
    - { name: home-ci, token_env: CDEVENTS_TOKEN, packages: [site] }

automation:
  tokens:
    - name: release-bot
      token_env: RELEASE_BOT_TOKEN
      scopes: [start, read]
      packages: [js-utils, "frp-*"]
      recipes: [gate-wave]
      kinds: [release, deploy]
      targets: [coolify-main]
    - { name: reader, token_file: /run/secrets/reader, scopes: [read] }

projects:
  - name: telperion
    repo: telperiontech/telperion
    release: { github-release: {} }
    ci: { github-actions: { workflow: "{package}.publish.yml" } }
    packages:
      js-utils: { path: libs/js-utils/, artifact: { npm: "@telperion/js-utils" } }
      docs: { ci: none, release: none }
      frp-gate:
        branch: release
        release: { github-dispatch: { workflow: release.yml, inputs: { what: "{package}@{version}" } } }
        artifact: { oci: ghcr.io/telperiontech/frp-gate }
        deploy:
          - coolify-main: { app: abc123, tag: "{version}-community" }
          - http-check: { url: "https://gate.example.com/healthz", version: { header: X-Version } }

  - name: elsewhere
    repo: { git: https://git.example.com/acme/site.git }
    tag: "v{version}"
    release: { webhook: { url: "https://ci.example.com/hooks/release", secret_env: HOOK_SECRET } }
    packages:
      site:
        ci: cdevents
        deploy:
          - http-check: { url: "https://docs.example.com/version.json", version: { json: /version } }
          - cdevents: { environment: staging }

notify:
  web_url: https://beacon.example.com/
  alertmanager:
    - name: home
      url: https://alertmanager.example.com/
      token_env: AM_TOKEN
      labels: { receiver: ntfy }
    - name: failures
      url: "http://alertmanager:9093"
      username: beacon
      password_file: /run/secrets/am-password
      on: [failed, cancelled]
      resolve_after: 30m

recipes:
  - name: gate-wave
    fail-fast: true
    steps:
      js-utils: { release: js-utils, bump: minor }
      gate-deps: { update-deps: { package: frp-gate, deps: [js-utils], via: pr }, needs: [js-utils] }
      gate: { release: frp-gate, bump: patch, until: published, batch: false, needs: [gate-deps] }
      gate-live: { deploy: frp-gate, target: coolify-main, needs: [gate] }
`

func testEnv() Env {
	return Env{
		Getenv: func(k string) string {
			return map[string]string{"COOLIFY_TOKEN": "t", "HOOK_SECRET": "h", "CDEVENTS_TOKEN": "c", "RELEASE_BOT_TOKEN": "r", "AM_TOKEN": "a"}[k]
		},
		ReadFile: func(p string) ([]byte, error) {
			if p == "/run/secrets/am-password" {
				return []byte("pw"), nil
			}
			if p == "/run/secrets/reader" {
				return []byte("bcn_reader"), nil
			}
			if p == "/run/secrets/app.pem" {
				return []byte("-----BEGIN RSA PRIVATE KEY-----"), nil
			}
			return nil, fs.ErrNotExist
		},
	}
}

func mustResolve(t *testing.T, src string) *File {
	t.Helper()
	f, err := Parse([]byte(src))
	if err != nil {
		t.Fatal(err)
	}
	return f
}

func TestResolveExample(t *testing.T) {
	c, err := mustResolve(t, example).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}
	js, _ := c.Package("js-utils")
	if js.Tag != "{package}-v{version}" || js.CI.GitHubActions.Workflow != "js-utils.publish.yml" ||
		js.Artifact.NPM.Registry != DefaultNPMRegistry || js.Repo.URL != "https://github.com/telperiontech/telperion.git" {
		t.Errorf("js-utils = %+v", js)
	}
	if chain := js.Chain(); len(chain) != 3 || chain[2] != model.Published {
		t.Errorf("js-utils chain = %v", chain)
	}
	if docs, _ := c.Package("docs"); docs.CI != nil {
		t.Error("ci: none did not turn the project default off")
	}
	gate, _ := c.Package("frp-gate")
	if gate.Artifact.OCI.Registry != "ghcr.io" || gate.Artifact.OCI.Name != "telperiontech/frp-gate" ||
		len(gate.Deploy) != 2 || gate.Deploy[1].Target != "gate.example.com" || gate.Deploy[0].Coolify.Tag != "{version}-community" {
		t.Errorf("frp-gate = %+v", gate)
	}
	site, _ := c.Package("site")
	if chain := site.Chain(); len(chain) != 3 || chain[2] != model.Deployed || site.Tag != "v{version}" ||
		!site.CI.CDEvents || !site.Deploy[1].CDEvents || site.Deploy[1].Target != "staging" {
		t.Errorf("site = %+v chain %v", site, chain)
	}
	if js.Release.Kind() != "github-release" || js.Release.GitHubRelease.Notes != "generate" || js.Path != "libs/js-utils" {
		t.Errorf("js-utils release %+v path %q", js.Release, js.Path)
	}
	if docs, _ := c.Package("docs"); docs.Release != nil {
		t.Error("release: none did not turn the project default off")
	}
	if gate.Branch != "release" || gate.Release.GitHubDispatch.Inputs["what"] != "{package}@{version}" {
		t.Errorf("frp-gate branch %q release %+v", gate.Branch, gate.Release.GitHubDispatch)
	}
	if site.Release.Webhook.Secret.Env != "HOOK_SECRET" || c.GitHub.WebhookSecret.Env != "HOOK_SECRET" {
		t.Errorf("site release %+v", site.Release)
	}
	if len(c.CDEvents) != 1 || !c.CDEvents[0].Allows("site") || c.CDEvents[0].Allows("js-utils") {
		t.Errorf("cdevents = %+v", c.CDEvents)
	}
}

func TestResolveErrors(t *testing.T) {
	cases := map[string]string{
		"unknown key": `projects: [{name: a, repo: o/r, packages: {a: {artifakt: {}}}}]`,
		"image tag without version": `targets: {t: {coolify: {url: "https://c.example.com", token_env: COOLIFY_TOKEN}}}
projects: [{name: a, repo: o/r, packages: {a: {deploy: [{t: {app: x, tag: community}}]}}}]`,
		"image tag twice": `targets: {t: {coolify: {url: "https://c.example.com", token_env: COOLIFY_TOKEN}}}
projects: [{name: a, repo: o/r, packages: {a: {deploy: [{t: {app: x, tag: "{version}-{version}"}}]}}}]`,
		"image tag not a tag": `targets: {t: {coolify: {url: "https://c.example.com", token_env: COOLIFY_TOKEN}}}
projects: [{name: a, repo: o/r, packages: {a: {deploy: [{t: {app: x, tag: "{version}/community"}}]}}}]`,
		"unknown target": `projects: [{name: a, repo: o/r, packages: {a: {deploy: [{nowhere: {app: x}}]}}}]`,
		"missing secret": `targets: {t: {coolify: {url: "https://c.example.com", token_env: UNSET}}}
projects: [{name: a, repo: o/r, packages: {a: {}}}]`,
		"tag clash":           `projects: [{name: a, repo: o/r, tag: "{version}", packages: {x: {}, y: {}}}]`,
		"duplicate package":   `projects: [{name: a, repo: o/r, packages: {x: {}}}, {name: b, repo: o/s, packages: {x: {}}}]`,
		"image with tag":      `projects: [{name: a, repo: o/r, packages: {x: {artifact: {oci: ghcr.io/o/x:1.0}}}}]`,
		"bad name":            `projects: [{name: A, repo: o/r, packages: {x: {}}}]`,
		"ci on git repo":      `projects: [{name: a, repo: {git: "https://git.example.com/x.git"}, ci: {github-actions: {workflow: w.yml}}, packages: {x: {}}}]`,
		"release without app": `projects: [{name: a, repo: o/r, release: {github-release: {}}, packages: {x: {}}}]`,
		"two triggers":        `projects: [{name: a, repo: o/r, release: {github-release: {}, webhook: {url: "https://x.example.com", secret_env: HOOK_SECRET}}, packages: {x: {}}}]`,
		"webhook no secret":   `projects: [{name: a, repo: o/r, release: {webhook: {url: "https://x.example.com"}}, packages: {x: {}}}]`,
		"bad placeholder": `github: {app_id: 1, private_key_file: /run/secrets/app.pem}
projects: [{name: a, repo: o/r, release: {github-dispatch: {workflow: r.yml, inputs: {v: "{nope}"}}}, packages: {x: {}}}]`,
		"recipe cycle": `github: {app_id: 1, private_key_file: /run/secrets/app.pem}
projects: [{name: a, repo: o/r, release: {github-release: {}}, packages: {x: {}}}]
recipes: [{name: r, steps: {a: {release: x, bump: patch, needs: [b]}, b: {deploy: x, target: t, needs: [a]}}}]`,
		"recipe stray field": `github: {app_id: 1, private_key_file: /run/secrets/app.pem}
projects: [{name: a, repo: o/r, release: {github-release: {}}, packages: {x: {}}}]
recipes: [{name: r, steps: {a: {release: x, bump: patch, target: t}}}]`,
		"recipe two kinds": `github: {app_id: 1, private_key_file: /run/secrets/app.pem}
projects: [{name: a, repo: o/r, release: {github-release: {}}, packages: {x: {}}}]
recipes: [{name: r, steps: {a: {release: x, bump: patch, deploy: x}}}]`,
		"recipe unknown package": `projects: [{name: a, repo: o/r, packages: {x: {}}}]
recipes: [{name: r, steps: {a: {release: nope, bump: patch}}}]`,
		"recipe unknown key": `projects: [{name: a, repo: o/r, packages: {x: {}}}]
recipes: [{name: r, steps: {a: {release: x, bmp: patch}}}]`,
		"path outside": `projects: [{name: a, repo: o/r, packages: {x: {path: ../x}}}]`,
		"token unknown scope": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: [admin]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token no scope": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: []}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token no secret": `automation: {tokens: [{name: t, scopes: [read]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token unknown package": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: [read], packages: [nope]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token unknown recipe": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: [start], recipes: [nope]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token limit without start": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: [read], kinds: [release]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"token duplicate": `automation: {tokens: [{name: t, token_env: HOOK_SECRET, scopes: [read]}, {name: t, token_env: HOOK_SECRET, scopes: [read]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
		"alertmanager bad url":        `notify: {alertmanager: [{name: a, url: "alertmanager:9093"}]}`,
		"alertmanager bad outcome":    `notify: {alertmanager: [{name: a, url: "http://am:9093", on: [running]}]}`,
		"alertmanager own label":      `notify: {alertmanager: [{name: a, url: "http://am:9093", labels: {severity: page}}]}`,
		"alertmanager bad label":      `notify: {alertmanager: [{name: a, url: "http://am:9093", labels: {"re-ceiver": x}}]}`,
		"alertmanager short":          `notify: {alertmanager: [{name: a, url: "http://am:9093", resolve_after: 10s}]}`,
		"alertmanager no secret":      `notify: {alertmanager: [{name: a, url: "http://am:9093", token_env: UNSET}]}`,
		"alertmanager no password":    `notify: {alertmanager: [{name: a, url: "http://am:9093", username: u}]}`,
		"alertmanager no username":    `notify: {alertmanager: [{name: a, url: "http://am:9093", password_env: AM_TOKEN}]}`,
		"alertmanager token and user": `notify: {alertmanager: [{name: a, url: "http://am:9093", token_env: AM_TOKEN, username: u, password_env: AM_TOKEN}]}`,
		"alertmanager duplicate":      `notify: {alertmanager: [{name: a, url: "http://am:9093"}, {name: a, url: "http://am:9094"}]}`,
		"notify bad web url":          `notify: {web_url: beacon.example.com}`,
		"cdevents unknown": `cdevents: {sources: [{name: s, token_env: HOOK_SECRET, packages: [nope]}]}
projects: [{name: a, repo: o/r, packages: {x: {}}}]`,
	}
	for name, src := range cases {
		t.Run(name, func(t *testing.T) {
			f, err := Parse([]byte(src))
			if err == nil {
				_, err = f.Resolve(testEnv())
			}
			if err == nil {
				t.Fatal("accepted")
			}
		})
	}
}

func TestApplyExportRoundTrip(t *testing.T) {
	ctx := context.Background()
	st, err := store.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	c, err := mustResolve(t, example).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}

	dry, err := Apply(ctx, st, c, true)
	if err != nil || len(dry.Changes) == 0 {
		t.Fatalf("dry run = %+v %v", dry, err)
	}
	if cur, _ := st.LoadCatalog(ctx); len(cur.Packages) != 0 {
		t.Fatal("a dry run changed the store")
	}

	res, err := Apply(ctx, st, c, false)
	if err != nil {
		t.Fatal(err)
	}
	if got := len(res.Changes); got != 1+1+2+4+1+2+1+1 { // github, target, 2 projects, 4 packages, cdevents source, 2 tokens, notify, recipe
		t.Errorf("changes = %v", res.Changes)
	}
	if again, _ := Apply(ctx, st, c, false); len(again.Changes) != 0 {
		t.Errorf("a second apply changed %v", again.Changes)
	}

	stored, _ := st.LoadCatalog(ctx)
	out, err := Export(stored)
	if err != nil {
		t.Fatal(err)
	}
	back, err := mustResolve(t, string(out)).Resolve(testEnv())
	if err != nil {
		t.Fatalf("exported file is invalid: %v\n%s", err, out)
	}
	if d := Diff(stored, back); len(d) != 0 {
		t.Errorf("export | apply changes %v\n%s", d, out)
	}
	if !strings.Contains(string(out), "repo: telperiontech/telperion") || strings.Contains(string(out), "registry.npmjs.org") {
		t.Errorf("export does not use the short forms:\n%s", out)
	}
}

func TestApplyRemovesObservations(t *testing.T) {
	ctx := context.Background()
	st, _ := store.Open(ctx, ":memory:")
	defer st.Close()
	c, _ := mustResolve(t, example).Resolve(testEnv())
	if _, err := Apply(ctx, st, c, false); err != nil {
		t.Fatal(err)
	}
	if _, err := st.Observe(ctx, []model.Obs{{Package: "docs", Version: "1.0.0", Stage: model.Tagged, State: model.OK}}); err != nil {
		t.Fatal(err)
	}
	c.Packages = c.Packages[1:] // drop "docs" (sorted first)
	if _, err := Apply(ctx, st, c, false); err != nil {
		t.Fatal(err)
	}
	states, _ := st.States(ctx, "docs")
	if len(states) != 0 {
		t.Errorf("observations of a removed package survived: %+v", states)
	}
	if _, err := Parse([]byte("")); err == nil || errors.Is(err, nil) {
		t.Error("an empty file parsed")
	}
}

func TestRecipes(t *testing.T) {
	ctx := context.Background()
	st, _ := store.Open(ctx, ":memory:")
	defer st.Close()
	c, err := mustResolve(t, example).Resolve(testEnv())
	if err != nil {
		t.Fatal(err)
	}
	r, ok := c.Recipe("gate-wave")
	if !ok || !r.FailFast || !r.Managed || len(r.Steps) != 4 {
		t.Fatalf("recipe = %+v", r)
	}
	if s, _ := r.Step("gate"); s.Type != model.StepRelease || s.Package != "frp-gate" || !s.NoBatch || s.Until != model.Published {
		t.Errorf("gate = %+v", s)
	}
	if s, _ := r.Step("gate-deps"); s.Type != model.StepUpdateDeps || s.Via != model.ViaPR || s.Deps[0] != "js-utils" {
		t.Errorf("gate-deps = %+v", s)
	}
	if _, err := Apply(ctx, st, c, false); err != nil {
		t.Fatal(err)
	}
	ui := model.Plan{Name: "mine", Steps: []model.PlanStep{{Key: "a", Type: model.StepRelease, Package: "js-utils", Bump: "patch"}}}
	if err := st.SaveRecipe(ctx, ui); err != nil {
		t.Fatal(err)
	}
	if err := st.SaveRecipe(ctx, model.Plan{Name: "gate-wave"}); !errors.Is(err, store.ErrManaged) {
		t.Errorf("a UI save replaced a file recipe: %v", err)
	}
	if again, _ := Apply(ctx, st, c, false); len(again.Changes) != 0 {
		t.Errorf("a UI recipe shows up as a change: %v", again.Changes)
	}
	stored, _ := st.LoadCatalog(ctx)
	if mine, ok := stored.Recipe("mine"); !ok || mine.Managed {
		t.Errorf("the UI recipe after apply = %+v %v", mine, ok)
	}
	out, err := ExportRecipes(ui)
	if err != nil || !strings.Contains(string(out), "recipes:\n    - name: mine\n      steps:\n        a:\n            release: js-utils\n            bump: patch\n") {
		t.Errorf("export =\n%s %v", out, err)
	}
	if err := st.DeleteRecipe(ctx, "gate-wave"); !errors.Is(err, store.ErrManaged) {
		t.Errorf("a file recipe was deleted: %v", err)
	}
	if err := st.DeleteRecipe(ctx, "mine"); err != nil {
		t.Error(err)
	}
}
