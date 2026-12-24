# Beacon

A small self-hosted panel for the release lifecycle of packages across repos: where each version
stands (tagged, built, published, deployed), which versions are stuck between two stages, and
buttons to release, deploy and re-run. See the [design](DESIGN.md) and the [roadmap](ROADMAP.md).

**Status: Phase 3 (release plans).** Beacon observes tags, CI runs, registries and deployments
and shows the gaps between them, live. A release, a deploy or a re-run of a failed build is a button
with a preview, and Beacon follows it through the chain; a release can deploy the new version on
the package's targets in the same click. Plans chain releases, dependency
updates and deploys (`needs:`), from recipes in the config file or built in the UI.

![The Packages page: each package's newest version and its chain, with a failed build on top and a plan running](docs/images/overview.png)

Beacon reads what each platform already knows, keeps it in one SQLite database and writes only
when you start something:

```mermaid
flowchart LR
  ui["You, in the UI<br/>sees every chain live"] -->|"preview, start"| runner
  automation["Scripts, CI and AI sessions<br/>/api/v1, /mcp"] -->|"preview, start"| runner
  runner["Beacon's plan runner<br/>releases, update-deps, deploys"]
  runner -->|"tags, releases,<br/>commits, pull requests"| github["GitHub or any git host<br/>tags, Actions runs"]
  runner -->|deploys| targets["Targets<br/>Coolify, http-check"]
  registries["Registries<br/>npm, OCI"]
  github & registries & targets -->|"read"| observer["Beacon's observer<br/>polls hot, warm and cold"]
  observer --> db[("SQLite<br/>versions, stages, runs")]
```

## Quick start

```sh
docker run -d --name beacon -p 7700:7700 -p 7701:7701 \
  -e BEACON_ADMIN_PASSWORD_FILE=/run/secrets/beacon-admin \
  -e BEACON_CONFIG=/config/beacon.yaml \
  -v ./beacon.yaml:/config/beacon.yaml:ro \
  -v ./secrets:/run/secrets:ro \
  -v beacon-data:/data \
  ghcr.io/telperiontech/beacon:latest
```

Open <http://localhost:7701> and log in with the admin password.

For a server, [`examples/`](examples) has Beacon behind Caddy:

| File | What it is |
| --- | --- |
| [`compose.yml`](examples/compose.yml) | Caddy and Beacon |
| [`Caddyfile`](examples/Caddyfile) | the admin site and the ingest site (webhooks, `/api/v1`, `/mcp`), `/metrics` kept private |
| [`beacon.yaml`](examples/beacon.yaml) | the config for this repo's own packages |
| [`.env.example`](examples/.env.example) | the secrets |

| Port | Listener | Serves |
| --- | --- | --- |
| 7700 | ingest | `/healthz`, `/metrics`, `POST /hooks/github` (App webhooks), `POST /cdevents`, the automation API `/api/v1` and the MCP server `/mcp` (API tokens). The only part that may face the internet, and only if push events or automation are wanted. |
| 7701 | admin | The UI, the JSON API and its SSE stream. Keep it behind a reverse proxy such as Caddy. |

```mermaid
flowchart LR
  internet(("GitHub, scripts,<br/>AI sessions")) --> ingestSite["Caddy<br/>beacon.example.com"]
  team(("Your team")) --> adminSite["Caddy<br/>beacon-admin.example.com"]
  ingestSite --> ingest["ingest :7700<br/>/hooks/github, /cdevents<br/>/api/v1, /mcp"]
  adminSite --> admin["admin :7701<br/>UI, /api, live updates"]
  ingest & admin --- db[("/data/beacon.db")]
```

The image is distroless (`static-debian12:nonroot`), multi-arch (amd64, arm64), keeps its SQLite
database in `/data`, and its `HEALTHCHECK` runs `beacon healthcheck`.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `BEACON_ADMIN_PASSWORD` / `_FILE` | (required) | Admin password, at least 12 characters |
| `BEACON_CONFIG` | | YAML config applied at every start; an invalid file stops the start |
| `BEACON_DB` | `/data/beacon.db` | SQLite database |
| `BEACON_INGEST_ADDR` | `:7700` | Ingest listener (`beacon healthcheck` asks its `/healthz`) |
| `BEACON_ADMIN_ADDR` | `:7701` | Admin listener |
| `BEACON_POLL_HOT` / `_WARM` / `_COLD` | `15s` / `2m` / `15m` | Poll intervals: a stage in progress / a change in the last 30 min / everything else |
| `BEACON_POLL_WORKERS` | `4` | Concurrent polls |
| `BEACON_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |
| `GOMEMLIMIT` | `48MiB` | Go's soft memory limit; set in the image |

## Config file

One YAML file binds packages to platforms ([design/config.md](design/config.md)). Parsing is strict
(unknown keys are errors), everything is validated before anything changes, and the whole file is
applied in one transaction. Secrets are never in the file: `token_env`, `token_file` and
`private_key_file` name where they are.

```yaml
github:                     # a GitHub App (permissions below)
  app_id: 123456
  private_key_file: /run/secrets/beacon-github-app.pem
  webhook_secret_env: BEACON_GITHUB_WEBHOOK_SECRET   # optional: App webhooks

targets:
  coolify-main:
    coolify: { url: https://coolify.example.com, token_env: COOLIFY_TOKEN }
    limit: 1                # deploys at a time (default 1)

cdevents:                   # optional: who may POST CDEvents to /cdevents
  sources:
    - { name: home-ci, token_env: BEACON_CDEVENTS_HOME_CI, packages: [site] }

automation:                 # optional: API tokens for /api/v1 (more can be created on the Tokens page)
  tokens:
    - name: release-bot
      token_env: BEACON_TOKEN_RELEASE_BOT
      scopes: [read, start]   # read, logs, start, major, control, recipes
      packages: [js-utils, "ng-*"]   # optional limits: packages, recipes, kinds, targets

projects:
  - name: telperion
    repo: telperiontech/telperion         # or { git: https://git.example.com/x/y.git, token_env: ... }
    tag: "{package}-v{version}"           # the default
    branch: main                          # releases tag its head; default: the repo's default branch
    release: { github-release: { notes: generate } }
    ci: { github-actions: { workflow: "{package}.publish.yml" } }
    packages:
      js-utils: { path: libs/js-utils, artifact: { npm: "@telperion/js-utils" } }
      docs: { ci: none, release: none }
      frp-gate:
        path: apps/frp-gate
        artifact: { oci: { image: ghcr.io/telperiontech/frp-gate, platforms: [linux/amd64, linux/arm64] } }
        deploy:
          - coolify-main: { app: "<application uuid>" }
          - http-check: { url: "https://gate.example.com/healthz", version: { header: X-Version } }

  - name: elsewhere
    repo: { git: https://git.example.com/acme/site.git }
    release: { webhook: { url: https://ci.example.com/hooks/release, secret_env: SITE_HOOK_SECRET } }
    packages:
      site:
        ci: cdevents                      # built is only reported, by CDEvents
        deploy:
          - cdevents: { environment: staging }

notify:                     # optional: report finished runs (see Notifications below)
  web_url: https://beacon.example.com     # links to the run's page
  alertmanager:
    - name: home
      url: http://alertmanager.example.com:9093
      labels: { receiver: ntfy }          # added to every alert, for routing

recipes:                    # saved plans, see Plans below
  - name: gate-wave
    fail-fast: true         # a failed step cancels the steps that have not started
    steps:
      js-utils:  { release: js-utils, bump: minor }
      gate-deps: { update-deps: { package: frp-gate, deps: [js-utils], via: pr }, needs: [js-utils] }
      gate:      { release: frp-gate, bump: patch, needs: [gate-deps] }
      gate-live: { deploy: frp-gate, target: coolify-main, needs: [gate] }
```

Each version of a package moves along its chain, and the config says which stages it has. A
library has no `deploy`, a site built elsewhere has only `tagged` and `deployed`:

```mermaid
flowchart LR
  tagged["tagged<br/>the tag exists"] -->|ci| built["built<br/>its CI run succeeded"]
  built -->|artifact| published["published<br/>the registry has it"]
  published -->|deploy| deployed["deployed<br/>each target runs it"]
```

When a stage is ok and the next one is missing or failed, the version has a gap. A failed stage is
stuck at once; a missing one after the stage's time limit:

```mermaid
flowchart LR
  subgraph gap["notifier 1.13.0: a stuck gap"]
    t2["tagged"] --> b2["built: failed"] -.-> p2["published"] -.-> d2["deployed"]
  end
  subgraph ok["notifier 1.12.0: complete"]
    t1["tagged"] --> b1["built"] --> p1["published"] --> d1["deployed"]
  end
  classDef good fill:#d1fae5,stroke:#059669,color:#064e3b
  classDef bad fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  class t1,b1,p1,d1,t2 good
  class b2 bad
```

- A package's **chain** is its configured stages: `tagged` always, `built` with `ci`, `published`
  with `artifact`, `deployed` with `deploy`. Package names are unique across projects.
- Adapters: the `git` source (smart HTTP, any host; GitHub repos through the App), `github-actions`,
  `npm` (any npm registry: `{ name, registry, token_env }`), `oci` (any distribution registry; the
  newest version is checked for every listed platform), `coolify` (the version of the application's newest finished deployment; see
  below) and
  `http-check` (the version from a header, a JSON pointer or a regex).
- A **gap** is a version whose stage is ok while the next one is missing or failed. It counts as
  stuck when it failed, or after 10 min (built), 45 min (published) or 24 h (deployed). Versions
  older than the newest one that completed its chain are not reported.
- **Release triggers** (`release:`, project default, package override, `none` to turn it off):
  `github-release` (a GitHub release, or with `tag_only: true` only the tag, at the branch head;
  `notes: generate | package | none`: `generate` has GitHub write them since the package's previous
  tag, `package` has Beacon list the commits in the package's `path`, grouped by Conventional
  Commits type; a commit whose scope names other packages of the repo and not this one, e.g.
  `fix(ts-utils): …` in messenger's folder, is theirs and is left out, and the package's own
  scope is not repeated on its lines), `github-dispatch` (`workflow: release.yml`, `inputs:` with `{package}`,
  `{version}`, `{tag}`, `{bump}`, `{notes}` (the notes Beacon writes); default `package` and
  `version`) and `webhook`
  (`url`, `secret_env`/`secret_file`; see [Actions](#actions)).
- `path` is the package's folder: the unreleased-changes count only includes commits that touch
  it. Without it every commit on the branch counts.
- **Prerequisite workflows** (`requires:`, project default, a package's own list replaces it,
  `requires: []` turns it off): workflows of the repo the package's build depends on, e.g. the one
  that builds the base image its Dockerfile starts `FROM`:
  `requires: [{ github-actions: { workflow: publish-base.yml } }]`. Before a release tags a commit
  (or a failed build is re-run), Beacon checks each one: up to date when no file its `on.push`
  path filter matches changed since its last successful run. A running or expected run makes the
  step wait (the preview shows it as a warning; an expected run that does not start within 10
  minutes fails the step), a failed one stops it (an error in the preview; re-run the workflow,
  then resume). See [design/plans.md](design/plans.md#prerequisite-workflows).
- Without a `github` block GitHub is read anonymously (60 requests an hour; polling slows down to
  fit), unreleased changes are not counted, and nothing can be written to GitHub.
- **GitHub App permissions:** Metadata read, Contents and Actions read (observing) or read and
  write (releases, dispatches, re-runs, `update-deps` commits), and Pull requests read and write
  only for `update-deps` with `via: pr`. Beacon mints read-only tokens for polling and, for each
  write, a token limited to that one repo (with Pull requests only for pull request steps). Webhook events: `push`, `create`, `release`,
  `workflow_run`, `registry_package`.
- **What the Coolify adapter measures** (checked against Coolify 4.7.10): the deployed version is
  that of the application's newest `finished` deployment (`GET /deployments/applications/{uuid}`;
  the record has no image tag, so it is read from the log line `Starting deployment of
  <image>:<tag>`), its state is the application's `status` (the running container's). The
  configured `docker_registry_image_tag` is not the running version: a deploy sets it before the
  deployment starts, and Coolify keeps it when it rolls an unhealthy container back. When the
  newest ended deployment failed, was cancelled or skipped, its version is shown failed on the
  target, and Beacon sets the image tag back to the running version, so the same version can be
  deployed again.
- **Image tag templates:** a Coolify deploy writes the bare version as the image tag (keeping a
  `v` prefix the application already uses). For an image that publishes several tags per
  release, `tag` picks one: `- coolify-main: { app: "<uuid>", tag: "{version}-community" }`
  deploys `1.4.0-community`, reads it back as `1.4.0`, and the version counts as published once
  that tag is in the registry. See [design/config.md](design/config.md).

## Actions

The package page offers what the package's adapters support: **release** (patch, minor or major
from the latest `{package}-v{version}` tag), **deploy** a published version on a Coolify target
that does not run it, and **re-run** the failed jobs of a failed GitHub Actions build.

![The package page: a minor release of billing-api that deploys on coolify-main once published, previewed before it starts](docs/images/release-preview.png)

Each action:

1. **Preview.** The exact version change, the tag and the commit it will point at, the unreleased
   commits, what the trigger will do, and what it would wait for. Nothing is written. A major
   version change needs its own tick.
2. **Start.** Beacon computes the preview again; if anything moved (a new tag, a new commit on the
   branch), it shows the new preview instead of starting.
3. **Run.** An action is a one-step plan run: it takes the package's lock (one active step per
   package), for a deploy a slot on its target (`limit`), and a repo lock only while it writes.
   Before writing it checks whether the result exists already (the tag, the running version) and
   then follows it instead of firing again. Restarts are safe: the intent is stored before the
   write, and a dispatch or webhook is never sent twice.
4. **Done when the chain says so.** A release is done when its last stage (e.g. `published`) is ok
   for the new version, and failed when a stage on the way fails, when the tag does not appear
   within 30 minutes, or after 2 hours without progress. A deploy that started a deployment is
   done when that deployment finished and failed when it failed, was cancelled or skipped (what the
   target reports does not decide it); an adopted deploy is done when the target reports the version. The **Runs** page and the package page follow it live; a running action can be
   cancelled (what it started, such as a CI run, goes on).

A release that deploys once it is published, from the click to the end:

```mermaid
sequenceDiagram
  actor You
  participant B as Beacon
  participant G as GitHub
  participant T as Registry and target
  You->>B: Preview release (minor, deploy on coolify-main)
  B-->>You: 1.8.0 → 1.9.0, tag, commit, 3 changes, fingerprint
  You->>B: Start, with the fingerprint
  B->>B: Preview again: anything moved? Then show the new preview
  B->>G: Create the release billing-api-v1.9.0
  G-->>B: The tag, then the CI run (polled, or a webhook)
  T-->>B: 1.9.0 is published
  B->>T: Deploy 1.9.0 on coolify-main
  T-->>B: coolify-main runs 1.9.0
  B-->>You: Run done
```

Every start, step outcome and cancel is in the audit log, with who did it (`ui` or `api`).

The `webhook` trigger POSTs `{"event": "release", "package", "version", "tag", "bump", "branch",
"commit", "plan"}` with `X-Beacon-Signature-256: sha256=<hex HMAC-SHA256 of the body>` (GitHub's
scheme) and `X-Beacon-Delivery`, which is the same for a retried step.

## Plans

A plan is a set of steps ordered by `needs:` (a DAG); steps run in parallel once the steps they
need are done, and several plans can run at once. Recipes (`recipes:` in the file) and plans built
on the **Plans** page are the same thing: a built plan can be saved as a recipe in Beacon or shown
as YAML to paste into the file, and a run's plan can be copied back into the builder. A run is a
copy of its plan, so editing a recipe never changes a running plan.

The `gate-wave` recipe of the config above: the new js-utils goes into frp-gate's `package.json`
through a pull request, then frp-gate is released and deployed.

```mermaid
flowchart LR
  js["js-utils<br/>release, minor"] --> deps["gate-deps<br/>update-deps of frp-gate, via a PR"]
  deps --> gate["gate<br/>release frp-gate, patch"] --> live["gate-live<br/>deploy frp-gate on coolify-main"]
```

![A plan run: its graph and steps; a deploy that was adopted, a release waiting for its tag and the steps that need it](docs/images/run.png)

Each step of a run goes through these states:

```mermaid
stateDiagram-v2
  [*] --> waiting: it needs other steps
  [*] --> ready
  waiting --> ready: they are done
  waiting --> skipped: one of them failed
  ready --> blocked: a lock or a target limit
  blocked --> ready
  ready --> triggering: the intent is stored
  triggering --> running: fired, or its result exists already
  running --> paused: an update-deps PR waits to be merged
  paused --> running
  running --> done: the chain reached until
  running --> failed: a stage failed, or a timeout
  running --> cancelled
  done --> [*]
  failed --> [*]
  skipped --> [*]
  cancelled --> [*]
```

| Step | Does | Done when |
| --- | --- | --- |
| `release: <package>` with `bump` or `version` | Fires the package's trigger at the branch head as read when it fires (so it includes what the steps it needs committed). A `bump` starts from the highest release Beacon knows of the package, at any stage (a version published without a tag counts; prereleases such as `0.0.0-stage` do not), and a major change is one whose major number grows from it. A `version` must be newer than that one, unless its tag exists (then the step follows it) | `until:` (`tagged`, `built`, `published`, `deployed`), or the end of its chain |
| `update-deps: { package, deps, via }` | Sets `^<version>` for each dependency in the package's `<path>/package.json`: the version its release step in the plan reached, or its latest published one. Only plain ranges are rewritten; the rest of the file stays as it is. `via: commit` (default) commits to the branch; `via: pr` opens a pull request and **pauses** the step | The commit is made; with `via: pr`, the pull request is merged (closed without a merge: failed) |
| `deploy: <package>` with `target` | Deploys `version`, or the plan's release of the package, or its latest published version | The target reports the version |

- **Preview** shows every step in run order and as a graph: each version change (majors are named
  in the confirmation), each tag and commit, each range change and whether it is a commit or a pull
  request, the deploys, what is adopted, and what would wait. It reports cycles, unknown packages,
  missing triggers, and a step that uses a version released in the plan without needing that
  release.
- **Same-repo batching:** release steps of one repo and branch that fire together take one repo
  lock and tag one commit (`batch: false` opts a step out). Each is still followed on its own.
- **On failure** the steps that need the failed one are skipped and independent branches go on;
  with `fail-fast: true` the steps that have not started are cancelled. Started steps are never
  stopped. **Resume** runs a failed or cancelled run again: done steps stay done, and the others
  start over with the versions computed at the first attempt. An existing tag is followed, and its
  failed build is re-run.

### Push events

Beacon polls each job (the tags of a repo, the CI runs of a package, a registry, a target) on a
tier: hot while a stage is in progress, warm after a recent change, cold otherwise. Push events
only make it look sooner, or report what it cannot poll:

```mermaid
flowchart LR
  tiers["Tiers<br/>hot 15 s, warm 2 min, cold 15 min"] --> jobs["Poll jobs<br/>tags, CI runs, registries, targets"]
  webhook["GitHub App webhook<br/>POST /hooks/github"] -->|"poll these jobs now"| jobs
  jobs --> state[("Versions and their stages")]
  cdevents["CDEvents<br/>POST /cdevents"] -->|"an observation"| state
```

- **GitHub App webhooks** (`POST /hooks/github`, checked with the webhook secret) make Beacon poll
  the concerned jobs at once: tags, CI runs, packages. They never write state themselves.
- **CDEvents** (`POST /cdevents`, `Authorization: Bearer <source token>`; structured, batched or
  binary CloudEvents) become observations: `build.started/finished` → built, `artifact.packaged/
  published` → published, `service.deployed/upgraded/rolledback` → deployed on the event's
  environment. The package comes from the artifact's purl: `pkg:npm/...` and `pkg:oci/...` by the
  artifact coordinates in the config, `pkg:generic/<package>@<version>` by Beacon's package name.
  Events that map to no package are recorded in the audit log as `cdevents.unmatched`. A poll that
  disagrees wins at its next run.

## Notifications

A plan run that finishes (done, failed or cancelled) is reported to every Alertmanager in
`notify.alertmanager`, so its routes and receivers (ntfy, mail, chat) deliver it. Each run is one
alert, POSTed to `<url>/api/v2/alerts`:

| | |
|---|---|
| labels | `alertname: BeaconRun`, `run: <id>`, `state: done \| failed \| cancelled`, `severity: info \| warning \| critical` (done, cancelled, failed), `recipe` when started from one, plus the configured `labels` |
| annotations | `summary` (`<run title>: <state>`), `description` (a line per step: ✓ done, ✗ failed, ⊘ cancelled, – skipped, with the detail of those not done), `url` (with `web_url`) |
| `startsAt` / `endsAt` | now / now + `resolve_after` (default `1h`, at least `1m`; longer than the route's `group_wait`) |

```yaml
notify:
  web_url: https://beacon.example.com
  alertmanager:
    - name: home
      url: http://alertmanager.example.com:9093   # the base URL, without /api/v2
      token_env: BEACON_ALERTMANAGER_TOKEN        # optional: a bearer token for a proxy in front,
      # or basic auth: username: beacon, password_env (or password_file): BEACON_ALERTMANAGER_PASSWORD
      on: [done, failed, cancelled]               # the default
      labels: { receiver: ntfy }
      resolve_after: 1h
```

The alert fires once and resolves by itself, so give its receiver `send_resolved: false` for one
message per run. Put its route first, so routes on `severity` (e.g. info as mail only) do not catch
it, and keep it out of inhibit rules that compare labels Beacon does not set (`equal: [job]`
matches two alerts without a `job`). A route for it on the Alertmanager side:

```yaml
route:
  routes:
    - matchers: [alertname="BeaconRun"]
      receiver: ntfy
      group_by: [run]          # one message per run
      group_wait: 10s
      repeat_interval: 24h
receivers:
  - name: ntfy
    webhook_configs:
      - url: https://ntfy.example.com/beacon?template=alertmanager   # ntfy's built-in Alertmanager template
        send_resolved: false
```

The database is the outbox: a finished run stays unreported until every Alertmanager it goes to
took it, and is retried every minute, so a restart or an Alertmanager that is down loses nothing.
After 6 hours it is dropped with an error in the log. A resumed run is reported again when it
finishes again. Runs that finished before the upgrade that added notifications are not sent.

## Commands

Run them next to the server with `docker exec beacon beacon ...` (same database, WAL mode). The
client commands for scripts, which call a Beacon over HTTP, are under [CLI client](#cli-client).

| Command | Does |
| --- | --- |
| `beacon apply [-f FILE] [--dry-run]` | Applies a config file (default `$BEACON_CONFIG`); the server picks it up within 30 s |
| `beacon export` | Prints the stored config as YAML, with the recipes saved in Beacon |
| `beacon backup FILE` or `beacon backup -` | Writes a consistent copy of the database (`-`: to stdout) |
| `beacon healthcheck` | Exit 0 when the server answers `/healthz` |

## API

Under `/api` on the admin listener, with the UI's session cookie or HTTP Basic auth (any user name,
the admin password). The audit log names Basic calls `admin-api` and session calls `ui`; for scripts
and AI sessions use the [automation API](#automation-api) with a scoped token instead:

| Endpoint | Returns |
| --- | --- |
| `GET /api/overview` | Packages with their newest version, gaps, unreleased changes, possible actions and active run; stuck gaps first |
| `GET /api/packages/{name}` | Every version with its chain, recent events and runs |
| `GET /api/packages/{name}/events?before=&limit=` | Older events |
| `GET /api/packages/{name}/changelog` | The package's changelog compiled from its GitHub releases, newest version first: `{"package", "entries": [{"version", "tag", "url", "date", "prerelease", "body", "bodyHtml"}], "note"}`; `502` when the releases cannot be read |
| `GET /api/packages/{name}/changelog.md` | The same changelog as one Markdown document |
| `POST /api/actions/preview` | `{"kind": "release", "package", "bump"}` (or `"version"`; `"notes": true` previews the release notes to edit them), `{"kind": "deploy", "package", "version", "target"}`, `{"kind": "rerun", "package", "version"}`, `{"recipe": name}` or `{"plan": {"failFast", "steps": [{"key", "type", "package", "needs", ...}]}}` → the preview; writes nothing |
| `POST /api/actions` | The same request plus `"confirm": {"fingerprint", "major", "notes"}` from the preview (`notes`: release notes by step key, kept where they differ from the preview's) → `201 {"run": id}`; `409` (moved), `422` (errors) or `428` (major not ticked) with the current preview |
| `GET /api/runs?before=&limit=`, `GET /api/runs/{id}?wait=` | Plan runs and their steps; `wait` (e.g. `60s`, up to `120s`) answers when the run changes or ends |
| `POST /api/runs/{id}/cancel` | Cancels a running run |
| `POST /api/runs/{id}/resume` | Runs a failed or cancelled run again from where it stopped |
| `GET /api/recipes` | The recipes, from the file (`managed`) and saved in Beacon |
| `PUT /api/recipes/{name}`, `DELETE /api/recipes/{name}` | Saves (a plan as the body; `422` with its problems) or deletes a recipe saved in Beacon; a file recipe answers `409` |
| `POST /api/recipes/yaml` | A plan → `{"yaml"}`: its `recipes:` section for the config file |
| `GET /api/status` | The poll jobs: tier, last and next poll, last error |
| `GET /api/version` | `{"version"}`: the running Beacon's version (`dev` in a local build); the UI shows it in its footer |
| `GET /api/audit?before=&limit=&source=&actor=` | Logins, config applies, tokens, runs, unmatched CDEvents; `source` filters exactly, `actor` by prefix (e.g. `token:`) |
| `GET /api/config` | The stored config as `{"yaml", "ui_recipes"}`, as `beacon export` writes it (secret references only) |
| `GET /api/config.yaml` | The same YAML as a `beacon.yaml` download |
| `GET /api/config/file` | The config file (`BEACON_CONFIG`) as on disk: `{"path", "yaml", "changes", "error"}`, where `changes` is what the next start would apply; 404 when it is not set |
| `GET /api/tokens` | API tokens: the config file's and the UI's, with hint, scopes, limits, dates and state; never the token |
| `POST /api/tokens` | `{"name", "policy": {"scopes", "packages", "recipes", "kinds", "targets"}, "expiresInDays"}` → `201 {"token", "secret"}`: the secret only in this answer; `422` with the problems |
| `POST /api/tokens/{name}/revoke` | Revokes a UI token at once (`404` when there is no active one) |
| `GET /api/events` | Server-sent events: `{"packages": [...], "runs": [...]}` whenever packages or runs change |

### Automation API

Scripts and AI sessions use `/api/v1` on the **ingest** listener with an API token
(`Authorization: Bearer bcn_...`), so the admin listener can stay private. A token is created on
the Tokens page (shown once; Beacon keeps its SHA-256) or declared under `automation.tokens` in
the config file. Its scopes (`read`, `logs`, `start`, `major`, `control`, `recipes`) and limits
(packages, recipes, kinds, targets) say what it may do, and the audit log names it
`token:<name>`. Its answers are the admin API's JSON. Errors (in both APIs) are `{"error", "code"}`;
a missing scope is `403 forbidden`. Each token may make 60 requests a minute after a burst of 20 (a
start counts 10); over it, `429` with `Retry-After`. See [design/automation.md](design/automation.md).

```mermaid
flowchart LR
  cli["Scripts and CI<br/>the beacon CLI"] --> v1
  ai["AI sessions<br/>/mcp, the tools<br/>its scopes allow"] -->|in-process| v1
  v1["/api/v1<br/>checks the token's<br/>scopes, limits, rate"] -->|"403 or 429"| refused(["Refused"])
  v1 --> plans["Preview, start,<br/>follow"] --> audit[("Audit log<br/>token:name")]
```

| Endpoint | Returns |
| --- | --- |
| `GET /api/v1/whoami` | Any token: its name, kind (`beacon` or `config`), policy and expiry |
| `GET /api/v1/overview`, `/status`, `/recipes`, `/runs`, `/runs/{id}/timeline` | `read`: as in the admin API |
| `GET /api/v1/packages/{name}`, `/events`, `/changelog`, `/changelog.md` | `read`: as in the admin API |
| `GET /api/v1/runs/{id}?wait=60s&until=end` | `read`: the run; with `wait` (up to `120s`), it answers when the run changes or ends (with `until=end`: only when it ends), or when the wait is over |
| `GET /api/v1/runs/{id}/steps/{key}/logs/jobs/{job}?tail=`, `.../logs/deploy` | `logs`: as in the admin API |
| `POST /api/v1/preview` | `start`: the preview of an action, recipe or plan (as `POST /api/actions/preview`) with `refusals`: what the token may not start of it |
| `POST /api/v1/runs` | `start`: previews and starts in one call, no confirmation: the same request, optionally `"expect": fingerprint`. `201 {"run", "preview"}`; `403` with `refusals` beyond the token's limits (a major change needs `major`); `409` when the preview is no longer `expect`; `422` with errors. `Idempotency-Key` header: a retry answers `200 {"run", "replayed": true}` |
| `POST /api/v1/runs/{id}/cancel`, `/resume` | `control`, for runs whose steps the token reaches |
| `PUT /api/v1/recipes/{name}`, `DELETE ...` | `recipes` (and, with a recipe limit, a recipe it names) |

### MCP server

AI sessions (Claude Code and other MCP clients) use `/mcp` on the ingest listener with the same
tokens: streamable HTTP, stateless. A session sees only the tools its token's scopes allow. The
tools call `/api/v1` in-process, so limits, the rate limit and the audit log are the same (source
`mcp`). From Claude Code, with the URL and the token in your environment:

```sh
claude mcp add --transport http beacon "$BEACON_URL/mcp" \
  --header "Authorization: Bearer $BEACON_TOKEN"
```

| Tool | Scope | Does |
| --- | --- | --- |
| `overview`, `package`, `changelog`, `recipes`, `runs` | `read` | Packages, versions per stage, gaps, recipes and runs, as text |
| `run` | `read` | A run and its steps; `wait` (up to 50 s) answers when it changes or ends, with `until: end` only when it ends |
| `step_log` | `logs` and `read` | The end of a step's CI job log (default: the last failed job) or deployment log |
| `preview`, `start` | `start` | Preview an action, recipe or plan; start it with the preview's fingerprint as `expect` (and an optional idempotency key) |
| `cancel_run`, `resume_run` | `control` | As in `/api/v1` |

The person's confirmation is Claude Code's own (it asks before each tool call that is not
allowed); `start`'s description tells the model to show the preview first and pass its fingerprint.

```mermaid
sequenceDiagram
  actor P as You
  participant C as Claude Code
  participant B as Beacon /mcp
  P->>C: Release ui-kit, minor
  C->>B: preview
  B-->>C: The steps and the fingerprint
  C-->>P: Shows the preview
  P->>C: Yes
  C->>B: start, expect = fingerprint
  B-->>C: Run 42
  alt with the beacon CLI
    C->>B: beacon run-status 42 --wait, in the background
    B-->>C: Exits when the run ends
  else without it
    loop until the run ends
      C->>B: run, wait 50 s, until end
      B-->>C: The run, or a short progress
    end
  end
  C->>B: step_log, on a failure
  C-->>P: What ran, and how it ended
```

Each answer to `run` costs the session a model turn, so a long run is best followed outside the
conversation: `start` tells the model to run `beacon run-status ID --wait` in the background when
the [CLI](#cli-client) is installed. The session is free meanwhile and hears once, when the
command exits. A token with only the `read` scope is enough for that.

### CLI client

The `beacon` binary is also a client of `/api/v1`, for scripts and CI jobs: it reads the Beacon's
ingest URL from `BEACON_URL` and the token from `BEACON_TOKEN` (never a flag, so it stays out of
process lists and shell history). It prints the same text as the MCP tools; `--json` prints the
API's answer instead.

Install it from a checkout with Go; `-tags noui` leaves the UI out, so no UI build is needed:

```sh
cd apps/beacon && go install -tags noui ./cmd/beacon
```

```sh
export BEACON_URL=https://beacon.example.com BEACON_TOKEN=bcn_...
beacon status                                   # every package in one line, stuck gaps first
beacon run recipe libs --wait                   # preview, start, follow until it ends
beacon run release js-utils --bump patch --deploy prod --key "$CI_PIPELINE_ID" --wait
beacon run deploy web --target prod --dry-run   # the preview only
```

| Command | Does |
| --- | --- |
| `beacon whoami` | The token's name, scopes and limits |
| `beacon status`, `beacon package NAME`, `beacon runs [--limit N]` | The overview, a package, the newest runs |
| `beacon run-status ID [--wait]` | A run and its steps; `--wait` follows it, printing the steps that change |
| `beacon run WHAT [--dry-run] [--wait] [--key KEY]` | `release PKG [--bump B \| --version V] [--deploy T,...]`, `deploy PKG --target T [--version V]`, `rerun PKG [--version V]`, `recipe NAME` or `plan FILE\|-` (JSON). Prints the preview and starts it with the preview's fingerprint as `expect`, so what was printed is what starts; nothing starts when the preview has errors or refusals. `--key` is the idempotency key: a CI retry with the same key answers the first run |
| `beacon cancel ID`, `beacon resume ID [--wait]` | Control a run (`control` scope) |

Exit codes: `0` ok, `1` an error or a refused start, `2` a usage error; with `--wait`, `3` when
the run failed and `4` when it was cancelled. A rate-limited wait is sent again after
`Retry-After`.

`/metrics` on the ingest listener: `beacon_packages`, `beacon_gaps{stage}`,
`beacon_gaps_stuck{stage}`, `beacon_polls_total{layer,result}`.

## Development

The Go module is built and tested in Docker; no local Go toolchain is needed. The UI stage reads
the workspace libraries it imports (`@telperion/ng-pack`, `@telperion/ng-ui`, ...) and the Go stages
read [go-kit](../../libs/go-kit) from the repo root, passed as the named build context `workspace`,
so plain `docker build apps/beacon` does not work; use the Nx targets:

| Command | Does |
| --- | --- |
| `nx test beacon` | UI build, gzip budget check, `go vet` and `go test` of Beacon and go-kit |
| `nx build beacon` | The image `telperiontech/beacon:latest` |
| `nx run beacon:run` | Runs it (password `change-me-please`, no config): admin on <http://localhost:10505>, ingest on <http://localhost:10506> |
| `nx run beacon:rss-check` | The memory check below |
| `nx serve beacon-ui` | UI dev server on <http://localhost:10504>, `/api` proxied to 10505 |
| `nx run beacon-ui:check-budget` | Builds the UI and fails above 1 MB gzipped initial |

`nx build beacon-ui` writes to `internal/web/dist` (gitignored), where `go:embed` picks it up, so
with a local Go toolchain `go run ./cmd/beacon` works after a UI build.

### Memory check

The target is under 128 MB RSS idle. `test/rss/run.sh` starts the image next to
[`test/fakeplatform`](test/fakeplatform), a server that impersonates every platform Beacon reads (git,
the GitHub App and Actions APIs, an npm and an OCI registry, Coolify, http-check endpoints) over a
catalog of 30 packages whose versions keep moving through their chains. Beacon polls it with short
intervals for five minutes (`DURATION`); the check fails above `LIMIT_MB` (128), when packages are
missing or no gap is seen, or when a poll job ends in an error. CI runs it natively on amd64 and
arm64 before publishing.

### Screenshots

The screenshots in this README are taken from the real UI: `test/screenshots/run.sh` starts the
image next to the fake platform with its demo catalog (`-catalog demo`: a dozen packages with
readable names), lets the first new versions move, starts a recipe and captures the pages with
Playwright into `docs/images`. Run it again after a UI change (`BUILD=0` reuses built images).

### Checking that App-created tags start workflows

Beacon starts releases by creating tags with a GitHub App installation token and relies on the tag
push starting the package's `push: tags` workflow. `scripts/verify-app-tag-trigger.mjs` checks this
on a throwaway tag prefix: it creates one `beacon-probe-*` tag through the Releases API and one
through the Git refs API, waits for each to start
[`beacon-tag-probe.yml`](../../.github/workflows/beacon-tag-probe.yml) (which only echoes), and
deletes the tags and the release again. The runs stay in the Actions tab as evidence.

1. Install a GitHub App on the repo with **Contents: read and write** and **Actions: read**.
2. Mint an installation token
   ([GitHub docs](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)).
   It expires after an hour.
3. Make sure the commit you tag contains `.github/workflows/beacon-tag-probe.yml` (`--ref`, default
   `main`; before this is merged, push the branch and pass it).
4. Run it with the token in the environment, typed without echo so it stays out of the shell
   history:

   ```sh
   read -rs BEACON_PROBE_TOKEN && export BEACON_PROBE_TOKEN   # bash; PowerShell 7: $env:BEACON_PROBE_TOKEN = Read-Host -MaskInput
   node apps/beacon/scripts/verify-app-tag-trigger.mjs --repo OWNER/NAME --ref main
   unset BEACON_PROBE_TOKEN
   ```

It prints `PASS`/`FAIL` per API with the run's URL and the actor (the App's bot account), exits 0
only when both started a run, and never prints the token. If it is interrupted, delete leftover
`beacon-probe-*` tags and releases by hand.

### Release

`gh release create beacon-v0.1.0 --generate-notes` (or a pushed `beacon-vX.Y.Z` tag) runs
[`beacon.publish.yml`](../../.github/workflows/beacon.publish.yml): hadolint, the test stage and
the memory check on both architectures, then a multi-arch push to `ghcr.io/telperiontech/beacon`.

## License

[Apache-2.0](LICENSE)
