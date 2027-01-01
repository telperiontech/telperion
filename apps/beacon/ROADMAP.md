# Beacon roadmap

Phases for the [Beacon design](DESIGN.md). Phases 1–3 are the MVP: seeing the gaps, single actions,
chained plans. Each phase ends with a tagged image (`beacon-vX.Y.Z` → `ghcr.io/telperiontech/beacon`)
that runs in the owner's setup before the next phase starts.

## Phase 0: groundwork

- `apps/beacon`: `go.mod`, `cmd/beacon` (healthcheck only), `Dockerfile` (ui → src → test → build →
  distroless runtime, amd64 + arm64), `project.json` (`build`, `test`, `run`), `LICENSE`
  (Apache-2.0), README.
- `apps/beacon/ui`: Angular app `beacon-ui` (zoneless, `@telperion/ng-pack`, `@telperion/ng-ui`),
  bundle budget 250 KB gzipped, dev server on 10504.
- `beacon.publish.yml`: tag `beacon-vX.Y.Z`, hadolint + tests, multi-arch push, like
  `frp-gate.publish.yml`.
- Ports 10504–10506 (and 10531 for the later docs app) in `AGENTS.md` and in the owner's port
  registry.
- **Check:** a tag created by a GitHub App installation token (Releases API and Git refs API) starts a
  `push: tags` workflow, on a throwaway package. The release mechanism depends on it.
- Decided: `libs/go-kit` is started with Phase 1 (Beacon uses it; frp-gate switches over in its own change).

## Phase 1 (0.1): the overview, read-only

- YAML config: parse, validate, apply at start, `beacon apply --dry-run`, `export`, `backup`.
- SQLite store and migrations; observation loop with adaptive polling, backoff and rate-limit budget.
- Adapters, read side: `git`, `github` (App with read-only permissions), `github-actions`, `npm`,
  `oci`, `coolify` (running version), `http-check`.
- UI: package list with the chain per package, gaps first with their age, version timeline, links to
  CI runs and registries; live updates over SSE. Admin password login.
- `/healthz`, `/metrics`, audit log skeleton.
- **Measure:** idle RSS with the full telperion catalog on amd64 and arm64 (< 64 MB), and add the CI
  check for it.

Value: the gaps between tagged, built, published and deployed are visible for every package.

## Phase 2 (0.2): single actions

- GitHub App write permissions; `internal/secret` mints installation tokens.
- Triggers: `github-release` (default for this repo), `github-dispatch`, `webhook`.
- One-click actions: major/minor/patch release, deploy on Coolify, re-run failed build. Each as a
  one-step plan with preview, package/repo locks, target limits and audit.
- Inbound: GitHub App webhooks and CDEvents (`/cdevents`, per-source tokens, purl mapping).
- "Unreleased changes" column (GitHub compare).

Value: a release of this repo's packages is a button, and its progress to the registry is watched to
the end.

Built as: `internal/plan` (preview, start, the step state machine, locks and limits; an action is a
one-step run, so no separate `internal/action`), `internal/bind` (one adapter set and GitHub App per
catalog, shared by polling and plans), `internal/ingest` (webhooks, CDEvents). Write tokens are
minted per action and limited to the one repo. Config: `release:`, `branch`, `path` (for unreleased
changes), `github.webhook_secret_*`, `cdevents.sources`, and `ci: cdevents` / `deploy: - cdevents:`
for stages that are only reported. Left open: CDEvents `pipelinerun.*` and `service.removed` are
recorded as unmatched; a `github-dispatch` run is followed through its tag, not identified by id;
the Coolify deploy endpoints are unverified against a live instance.

## Phase 3 (0.3 → 1.0): release plans

- DAG plans: recipes in YAML, ad-hoc plans in the UI (template-driven plan builder), saving an ad-hoc
  plan as a recipe, export to YAML.
- Step types `release`, `update-deps` (`via: commit` and `via: pr`, PR pause), `deploy`.
- Same-repo batching, locks as SQLite leases, per-target concurrency limits.
- Failure handling: skip dependents, continue independent branches, optional fail-fast, resume,
  restart safety via stored trigger intents. DAG view in the UI.
- Preview screen with every version change, majors confirmed separately.

Built as (0.3): plans and recipes share one structure (`model.Plan`); actions, recipes and ad-hoc
plans go through the same preview, start and runner. `catalog.CheckPlan` validates recipes at apply
and plans at preview (cycles, unknown packages and targets, a step using a version released in the
plan without needing it). The runner moves steps in rounds and fires the release steps of one repo
and branch together (one repo lock, one commit). `update-deps` edits `package.json` ranges in place
(`internal/manifest`) through the GitHub contents API (`adapter/githubcontents`); `via: pr` mints a
token with Pull requests only for that step, and the paused step has no stall timeout. Resume keeps
done steps, retries the others with their stored versions and re-runs the failed build of an
adopted tag. Recipes saved in the UI are unmanaged rows; the file wins on a name clash. The UI has
the Plans page, the template-driven plan builder, YAML export and an SVG DAG view. Left open: the
generic `update-deps` form (a version string in any file, e.g. an image tag in a compose file in
another repo); a `github-dispatch` batch is one dispatch per package, not one dispatch with a list;
majors are confirmed with one tick that names them all, not one tick each.

1.0 when the owner's real chains (utility libraries → ng-pack/ng-ui → services → deploys) run through
Beacon.

## Phase 3.x: step progress and logs

See [design/step-logs.md](design/step-logs.md). Per release and deploy step, the run page shows the
stages it went through and their logs.

- Map Coolify's `skipped` deployment status; `Ref` (platform id) on observations; a `step_events`
  table written with every step change; each step's history on the run page. (Built.)
- CI progress: jobs and steps of the GitHub Actions run (conditional polling and `workflow_job`
  webhooks), kept in `ci_jobs` and shown on the run page. (Built.)
- Logs, streamed from the source and never stored: a finished job's log (its last MB, or all of it
  as a download), the Coolify deployment log live over SSE while someone watches. The log view
  (ANSI, groups) is a candidate for `@telperion/ng-ui`. (Built.)
- The npm check asks the per-version endpoint (uncached, unlike the packument's 5-minute CDN copy)
  while a step waits on `published`, and the timeline shows the checks. (Built.)
- Setup: the Coolify token needs `read:sensitive`; the GitHub App needs no new permission
  (`workflow_job` subscription optional).

## Phase 3.y: automation API and MCP server

See [design/automation.md](design/automation.md). Scripts and AI sessions use Beacon with their own
tokens, limited to what they need, and are named in the audit log.

- API tokens: created on a Tokens page (stored hashed) or declared in the YAML (`token_env`),
  with scopes (`read`, `logs`, `start`, `major`, `control`, `recipes`) and limits (packages,
  recipes, kinds, targets) checked against the run's preview. (Built.)
- `/api/v1` on the ingest listener: a stable JSON API over the same services as the UI; runs start
  in one call (policy instead of the confirm step, `expect` for an optional fingerprint check),
  idempotency keys, `?wait` on runs, a rate limit per token. (Built.)
- MCP server at `/mcp` (streamable HTTP, stateless) with read, log, preview, start and control
  tools, filtered by the token's scopes; checked with Claude Code. (Built.)
- CLI client commands (`beacon status`, `beacon run recipe libs --wait`, exit codes for CI). (Built.)

Before Phase 4, because its GitHub sign-in adds one more principal to the same permission model.
Left for later: GitHub Actions OIDC callers, OAuth for MCP clients.

## Phase 3.z: prerequisite workflows

See [design/plans.md](design/plans.md#prerequisite-workflows). A package may `require` workflows its
build depends on (the base image its Dockerfile starts `FROM`); a release does not tag, and a failed
build is not re-run, until they are up to date for the commit.

- `requires: [{ github-actions: { workflow: … } }]` on projects and packages (a package's list
  replaces the project's, `[]` turns it off). (Built.)
- The `githubworkflow` adapter: up to date when no file the workflow's `on.push` path filter matches
  changed since its last successful run; `ok`, `pending` (running or expected) or `failed`. (Built.)
- The preview lists the checks per step (`requires`), pending as a warning and a wait, failed as an
  error; the runner waits (`ExpectTimeout` when an expected run never starts) or fails the step.
  (Built.)

## Phase 4: setup comfort

- Config page: the running config as YAML (`beacon export`, with a download) and the config file as
  on disk with what the next start would change. (Built.)
- `catalog: nx` discovery (project.json + publish workflow tag patterns), artifact suggestions.
- UI editing of packages, targets and recipes as unmanaged rows (frp-gate's managed/unmanaged rules).
- "Sign in with GitHub" through the App with an allow-list; the audit log names a person.
- Docs app (`open-source.telperion.tr/beacon`, dev port 10531), example compose file with Caddy.

## Phase 5: more platforms

- Source/CI/trigger: GitLab, Gitea, Jenkins, `git-tag` push for non-GitHub hosts.
- Runtime: Dokploy, Portainer, Kubernetes.
- Artifact: ECR and other registries as asked for.
- Outbound CDEvents (Beacon as a producer); notifications when a gap gets old (finished runs are
  already reported to Alertmanager, `notify.alertmanager`).

## Phase 6 (2.0): deliveries and stores

See [design/deliveries.md](design/deliveries.md) and [design/stores.md](design/stores.md). Everything that
is handed over and then waits (npm staged publishing, a pull request, a store review) shares one lifecycle,
and plans can wait for it. Independent of phases 4 and 5.

### 6.1: the lifecycle

- Phases and who a delivery waits on, in `model`, the store and the observations; states, cells and gaps
  derived from them.
- Deploy targets by capability instead of Coolify checks; Coolify on the new adapter shape.
- `needs` with a phase; `paused` for every wait, without locks; `waiting` runs; the slow polling tier.
- A release step no longer adopts a tag that someone else created.
- `waiting` in the API's `?wait`, the MCP tools and the CLI.
- Notifications `your-turn`, `rejected`, `overdue`; "Your turn" on the overview.
- **Check:** the pull request step behaves as before, on the new lifecycle.

### 6.2: npm staged publishing

- A staged version is `submitted` and waits on you, with a link to approve it.
- **Check first:** whether a read-only token can list staged versions.

Value: the model runs with real approvals before any store account is needed. 2.0 is released here.

### 6.3: browser extension stores

- The `github-release` artifact; streamed transfers outside the runner.
- Chrome Web Store, then Edge Add-ons and Firefox Add-ons.
- Replacing and withdrawing a version in review; `key_expires` and its notification.

### 6.4: mobile and desktop stores

- The `rollout` step; release notes per language from the repo.
- Google Play, App Store and Mac App Store (with webhooks), Microsoft Store. Each when a product needs it.

## Later ideas

- A "who uses which version of this library" view from Beacon's own observations of dependents'
  manifests (no dependency bot).
