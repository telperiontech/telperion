# Automation API and MCP server

Part of the [Beacon design](../DESIGN.md).

## Problem

Everything Beacon does is reached through the UI, or through `/api` with the one admin password
(HTTP Basic). That is all-or-nothing: a script or an AI session that only needs to read the
overview, or to release one package, gets the same power as the owner, and the audit log cannot
tell them apart.

Beacon should be usable from automation:

- **scripts and CI jobs** (any CI: they call a REST API with a token),
- **AI sessions** (Claude Code and other MCP clients: they call tools on Beacon's MCP server).

Each caller has its own token, with only the permissions it needs, and is named in the audit log.

Out of scope for now: GitHub Actions OIDC (a workflow proving its identity without a stored
secret), OAuth for MCP clients, outbound notifications. The permission model below is built so
OIDC callers can be added later as one more kind of principal.

## Decisions

- **Two kinds of token, one policy shape.** UI tokens are created on a Tokens page and stored
  hashed (unmanaged rows). Config tokens are declared in the YAML with `token_env` / `token_file`,
  like CDEvents sources, and never stored. Both carry the same scopes and limits.
- **Automation starts runs in one call.** No preview-then-confirm round trip: the server computes
  the preview and starts it when the token's policy allows every step. Majors and the scope of what
  a run touches are guarded by the policy instead of a human tick (see [Starting a run](#starting-a-run)).
- **On the ingest listener.** `/api/v1` and `/mcp` are served next to `/hooks/github` and
  `/cdevents` on `:7700`: the listener that is already reachable from outside and already
  authenticates by bearer token. The admin listener stays as it is (UI, session, optional forward
  auth in Caddy), and its `/api` stays the UI's internal API, free to change.
- **One code path.** `/api/v1` and the MCP tools call the same `Views`, `plan.Env`, `Store` and
  runner as the UI's API. They add authentication, permission checks and a stable JSON shape, no
  logic of their own.

## Tokens

### Format

`bcn_` followed by 32 random bytes in base32 (lowercase, no padding). The prefix lets GitHub
secret scanning and log masking recognise a Beacon token; the first 8 characters after it are shown
in the UI to tell tokens apart.

### Storage

UI tokens keep only the SHA-256 of the token: it is high-entropy random data, so a slow password
hash adds nothing. Lookup is by hash (indexed), compared in constant time.

```sql
CREATE TABLE api_tokens (
	id         INTEGER PRIMARY KEY,
	name       TEXT NOT NULL,          -- shown in the audit log: token:<name>
	hint       TEXT NOT NULL,          -- first 8 characters after bcn_
	hash       BLOB NOT NULL UNIQUE,   -- sha256(token)
	policy     TEXT NOT NULL,          -- JSON, see Permissions
	created_at INTEGER NOT NULL,
	expires_at INTEGER,                -- NULL: never (the UI suggests 90 days)
	last_used  INTEGER,                -- updated at most once a minute
	revoked_at INTEGER
);
CREATE UNIQUE INDEX api_tokens_active_name ON api_tokens (name) WHERE revoked_at IS NULL;
```

The token is shown once, when it is created. Revoking takes effect immediately; expired and revoked
rows stay for the audit log. A name is unique among the tokens that are not revoked, so revoking a
token frees its name.

### Config tokens

```yaml
automation:
  tokens:
    - name: release-bot
      token_env: BEACON_TOKEN_RELEASE_BOT
      scopes: [read, start]
      packages: [js-utils, rx-utils]
```

Validation checks names (unique among the file's tokens), the secret reference, scopes, kinds and
the packages (names or globs), recipes and targets the limits name. The Tokens page refuses a name
the file uses, so `token:<name>` in the audit log means one token. `export` writes the reference,
never a value.

## Permissions

A policy is scopes plus limits:

| Scope | Allows |
|---|---|
| `read` | overview, packages, changelogs, runs, timelines, recipes, status |
| `logs` | step logs (CI job logs, deployment logs); separate, because logs can hold more than they should |
| `start` | starting actions, recipes and ad-hoc plans (includes preview) |
| `major` | starting runs that make a major version change |
| `control` | cancel and resume runs |
| `recipes` | saving and deleting UI recipes |

Limits (all optional; empty means no limit):

- `packages`: names or globs (`ng-*`). A run is allowed only when **every step of its preview**
  touches allowed packages. This is checked on the preview, so recipes and ad-hoc plans are
  covered by the same rule and a recipe cannot be used to reach a package the token cannot.
- `recipes`: the recipes the token may start by name.
- `kinds`: `release`, `deploy`, `rerun`, `update-deps`.
- `targets`: the deploy targets the token may deploy to.

`read` is always limited to what the catalog shows; there is no per-package read limit (Beacon is
an overview; hiding parts of it is not worth the complexity yet).

The admin session and Basic auth keep full power, as today.

## API (`/api/v1`)

Bearer token (`Authorization: Bearer bcn_...`). The handlers are the admin API's, behind the token
guard and a scope check (`api.NewAutomation`), so both APIs answer the same JSON (camelCase, as the
UI reads it). Within v1 fields only grow: new fields, never renamed or removed; when the UI's API
needs a breaking change, v1 gets its own type for that answer.

Errors, in both APIs, are `{"error": "...", "code": "..."}` with a stable code by status:
`bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `invalid` (422),
`confirmation_required` (428), `rate_limited`, `internal`, `upstream` (502). Answers of a start
that did not start also carry the current `preview`.

```
GET  /api/v1/whoami                           any token: its name, kind, scopes, limits, expiry
GET  /api/v1/overview                         read
GET  /api/v1/status                           read: the poll jobs
GET  /api/v1/packages/{name}                  read
GET  /api/v1/packages/{name}/events           read (?before, ?limit)
GET  /api/v1/packages/{name}/changelog        read (.md for Markdown)
GET  /api/v1/recipes                          read
PUT  /api/v1/recipes/{name}                   recipes
DEL  /api/v1/recipes/{name}                   recipes
POST /api/v1/preview                          start
POST /api/v1/runs                             start (+ major)
GET  /api/v1/runs                             read (?before, ?limit)
GET  /api/v1/runs/{id}                        read (?wait=60s)
GET  /api/v1/runs/{id}/timeline               read
GET  /api/v1/runs/{id}/steps/{key}/logs/jobs/{job}   logs (?tail=65536)
GET  /api/v1/runs/{id}/steps/{key}/logs/deploy       logs (server-sent events)
POST /api/v1/runs/{id}/cancel                 control
POST /api/v1/runs/{id}/resume                 control
```

### Starting a run

`POST /api/v1/runs` takes a `plan.Request` (action, recipe or ad-hoc plan) and optionally
`expect`, a preview fingerprint. It goes through `plan.Env.StartWith`, which computes the preview
once and lets the caller decide on it, so the policy is checked against the preview that starts:

1. The server computes the preview. With errors: `422 invalid` with the preview.
2. It checks the policy against the preview's steps (`access.Policy.Refusals`): the recipe name,
   and per step its kind, package (names or globs), deploy target, and `major` when the step makes
   a major change. A refusal is `403 forbidden` with `refusals` (one reason per refused step) and
   the preview, and is audited as `run.refused`.
3. When `expect` is given and the preview's fingerprint differs: `409 conflict` with the current
   preview (a caller that showed a preview to a person gets the same guarantee the UI has).
4. Otherwise the run starts with the preview's own fingerprint (and major tick) as the
   confirmation: `201 {"run": id, "preview": ...}`. Release notes are the ones Beacon writes.

`POST /api/v1/preview` answers the preview with `refusals` (empty when the token may start it), so
a caller can show what would happen and whether it is allowed before starting.

This keeps the UI's guarantees where they matter: a major still needs an explicit permission, and
the token's limits are checked against what the run will really do, not what the request names.

**Idempotency.** An `Idempotency-Key` header (up to 200 characters) makes a retried call answer the
run the first call started (`200 {"run", "replayed": true}`) instead of releasing twice. Keys are
kept per token for 24 hours (`idempotency_keys`: the key, the SHA-256 of the request body and the
run). The key is reserved before the start: a second call with it while the first still runs is
`409`, the same key with a different body `422`. A start that did not start frees its key, so the
retry of a refused or moved start is evaluated again; a reservation whose request never finished
(Beacon stopped) is free after 5 minutes.

**Control and recipes.** Cancel and resume need `control` and a policy that reaches every step of
the run (the same check as a start, without `major`). Saving and deleting recipes needs `recipes`
and, with a recipe limit, a recipe it names. What a saved recipe does is checked when it starts.

### Waiting for a run

`GET /api/v1/runs/{id}?wait=60s` answers at once when the run has ended, otherwise when it changes
(a broker notice naming the run) or after the wait (at most 120 s; the write deadline is extended
for it). With `&until=end` a change that leaves the run running does not end the wait. The broker is subscribed before the first read, so a change in between is not missed. A
script loops until the state is final; `beacon run --wait` does that for it.

### Rate limit

A token bucket per token in memory (go-kit `ratelimit`; 60 requests a minute after a burst of 20; a
start costs 10, also when it fails). Over it: `429 rate_limited` with `Retry-After`.

Wrong tokens are delayed a second each (go-kit `apitoken.Guard`) but not limited per remote
address: behind a reverse proxy every client has the proxy's address, so such a limit would let
one misconfigured client lock out the rest, and a 256-bit token cannot be guessed anyway.

## MCP server (`/mcp`)

Streamable HTTP, stateless (no session id; each request is answered with JSON), with the same
bearer token. Built on the official Go SDK (`github.com/modelcontextprotocol/go-sdk`, about 3 MB of
binary). Each request gets its own server that lists only the tools the token's scopes allow (the
schemas are cached across requests).

The tools call the `/api/v1` routes in-process (`api.AutomationRoutes`, the v1 routes without their
guard) with the caller in the request context. Scopes, the token's limits, refusals, idempotency,
the rate limit (one budget per token across `/api/v1` and `/mcp`) and the audit log are the API's;
the MCP layer only turns the JSON into text. The SDK's DNS-rebinding check (it refuses a request
to a local address with another Host) is off: the bearer token is what protects `/mcp`, and behind a
proxy on the same host the Host header is the public name.

Tools, listed only when the token has all their scopes:

| Tool | Scope | Does |
|---|---|---|
| `overview` | read | packages with their chain and gaps, compact (one line per package) |
| `package` | read | one package: versions per stage, unreleased changes, recent events |
| `changelog` | read | a package's changelog as Markdown |
| `recipes` | read | recipes with their steps |
| `runs` | read | recent runs |
| `run` | read | a run with its steps and their state; `wait` (≤ 50 s) to block for a change, or with `until: end` for its end |
| `step_log` | logs, read | the tail of a step's CI job log or deployment log (default 32 KB, ANSI stripped) |
| `preview` | start | what an action, recipe or plan would do, with its fingerprint |
| `start` | start | start it (as `POST /api/v1/runs`); takes `expect` and an idempotency key |
| `cancel_run`, `resume_run` | control | |

Tool results are text written for a model to read (short, stable order, versions and states
first), without structured content: Claude Code shows the model the structured content in place
of the text when a tool sends both (seen in the check), and scripts that want JSON call `/api/v1`.
An API error is a tool error with its code, the refusals and the current preview.

The human confirmation for an AI session is the client's own: Claude Code asks before each tool
call unless the tool is allowed. The `start` tool's description tells the model to call `preview`
first, show it, and pass its fingerprint as `expect`, so what the person agreed to is what starts.

Waiting costs a model nothing, but every answer costs a turn that re-reads its context. So the
answer of `start` points to `beacon run-status ID --wait` in the background (one notification, when
the command exits), and `run` with `until: end` is the way without the CLI: at most one turn per 50 s,
and a run still going is answered with its progress only. An event stream would not help: a tool
call that listens to it still blocks the turn.

Using it from Claude Code (URL and token come from the environment; nothing personal is committed):

```sh
claude mcp add --transport http beacon "$BEACON_URL/mcp" \
  --header "Authorization: Bearer $BEACON_TOKEN"
```

## CLI

The `beacon` binary gets client commands that use `/api/v1` with `BEACON_URL` and `BEACON_TOKEN`
(the token only from the environment: arguments show in process lists and shell history):

```sh
beacon status                         # the overview, gaps first
beacon run recipe libs --wait         # preview, start, follow; exit 3 if the run fails
beacon run release js-utils --bump patch --deploy prod --key "$CI_PIPELINE_ID" --wait
beacon runs; beacon run-status 42 --wait
```

`go install -tags noui ./cmd/beacon` builds it without the embedded UI, for machines that only need
the client.

What to run is a word and its argument (`release PKG`, `deploy PKG --target T`, `rerun PKG`,
`recipe NAME`, `plan FILE`) rather than `--recipe`/`--release` flags: a release's `--deploy`
targets and a deploy action would otherwise share a flag. Flags may stand anywhere.

`run` previews first and prints the preview, then starts with its fingerprint as `expect`: there
is no prompt (the token's policy is the confirmation), but what was printed is what starts. With
errors or refusals it starts nothing. `--wait` follows the run with `?wait=60s` and prints only
the steps that change; a `429` is sent again after `Retry-After`. Exit codes: 0 done, 1 error or
refused, 2 usage, 3 failed, 4 cancelled. `--json` prints the API's answers (one run per line
while following).

The text is the MCP tools' (`internal/report`), so a person and a model read the same lines.

## UI

- **Tokens page** (Settings): create (name, scopes, limits, expiry), the token shown once with a
  copy button, list with hint, scopes, last used and expiry, revoke. Config tokens are listed
  read-only, marked as managed.
- **Audit page**: a filter by actor; token callers appear as `token:<name>`.
- The run page names who started a run.

## Audit

Every `/api/v1` and MCP write is audited with `Actor{Source: "api" | "mcp", Who: "token:<name>"}`,
including refusals (`run.refused` with the reason). Token creation and revocation are audited as
the admin. Reads are not audited; `last_used` covers them.

## Packages

- go-kit `apitoken`: the token format (`bcn_` + 52 base32 characters), hash and hint, and
  `Guard[P]`, the bearer middleware that puts the caller and its audit actor in the context.
- go-kit `ratelimit`: the token bucket per key.
- `internal/access`: scopes and `Policy` (its own checks; `catalog.PolicyProblems` checks its
  references).
- `internal/token`: issuing UI tokens, finding the caller of a token (UI tokens by hash, config
  tokens by constant-time comparison), the guard for an interface (`api`, `mcp`).
- `internal/access/check.go`: `Policy.Refusals`, the check of a run's steps (start, cancel,
  resume).
- `internal/store/tokens.go`: the `api_tokens` rows.
- `internal/api/automation.go`: `NewAutomation`, the v1 routes over the admin API's handlers, with
  the token guard and scope checks.
- `internal/mcp`: the MCP tools over the same services.
- `internal/report`: the text of packages, runs, previews and API errors, for the MCP tools and the
  CLI.
- `internal/remote`: the API's error answer and its decoding (shared with the MCP tools' in-process
  calls), and the HTTP client with `Follow`, the `?wait` loop as an iterator.
- `cmd/beacon`: the client commands (`cmd_client.go`, `cmd_run.go`).

## Build order

1. Tokens: format, store, config tokens, middleware, policy, `whoami`, Tokens page, audit actor.
   (Built: also the audit page's source and actor filter.)
2. `/api/v1` read endpoints and `?wait`. (Built: also error codes in both APIs; the admin API's
   HTTP Basic calls are audited as `admin-api`, so `api` means a token.)
3. One-call start with policy checks, `expect`, idempotency; cancel, resume, recipes; rate limit.
   (Built: `plan.Env.StartWith`, `access.Policy.Refusals`, `POST /api/v1/preview` with refusals;
   no per-address limit for wrong tokens, see Rate limit.)
4. MCP server with the tools above; checked with Claude Code against a dev Beacon.
   (Built: `internal/mcp` over `api.AutomationRoutes`; text-only results, see MCP server.)
5. CLI client commands; docs (`README`, config reference).
   (Built: `whoami`, `status`, `package`, `runs`, `run-status`, `run`, `cancel`, `resume`; checked
   against a local Beacon.)
