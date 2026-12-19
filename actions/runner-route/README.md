# runner-route

A composite GitHub Action that decides **where a later job runs**. It walks an ordered
list of self-hosted runner targets and picks the first one that is free right now. If none
is free, it picks a fallback such as `ubuntu-latest`.

A target qualifies when:

1. the org has a self-hosted runner that is **online**, **not busy** and carries **all the
   target's labels** (from `GET /orgs/{org}/actions/runners`, all pages, labels matched
   case-insensitively, as GitHub matches them), and
2. if the target has a `status` endpoint, that URL answers `200` within 5 seconds with a
   JSON object whose `time` (unix seconds) is at most `max_age` seconds old and on which
   the `accept` jq expression is `true`.

The first qualifying target in the profile's order wins. If none qualifies, the fallback
is used, unless the config says to queue instead (see [When every target is busy](#when-every-target-is-busy)).
An error while checking a target (timeout, HTTP error, bad JSON, stale status, an
`accept` rule that fails on the answer) only means that target is skipped. The action
itself fails only on a missing or invalid config, an unknown profile, or a missing or
rejected token. When the runner list cannot be fetched for any other reason (network,
5xx), it logs a warning and uses the fallback.

The decision stays in one config file on the runner that runs this action, so changing a
rule (order, targets, the status rule) never touches the workflows that use it.

The action is bash with `curl` and `jq`. There is no Node and no build step.

## Usage

Two jobs: `route` runs on a small, always-up self-hosted runner and picks the runner;
`build` runs there.

```yaml
jobs:
  route:
    runs-on: [self-hosted, router]
    outputs:
      runner: ${{ steps.route.outputs.runner }}
    steps:
      - id: route
        uses: telperiontech/telperion/actions/runner-route@runner-route-v1.1.0
        with:
          profile: ci

  build:
    needs: route
    runs-on: ${{ fromJSON(needs.route.outputs.runner) }}
    steps:
      - uses: actions/checkout@v4
      - run: echo "building on ${{ runner.name }}"
```

`fromJSON` turns the output into a label array (`["self-hosted", "build-box"]`) or a single
label (`"ubuntu-latest"`), which `runs-on` takes as it is.

The config path and the token usually come from the route runner's environment
(`RUNNER_ROUTE_CONFIG`, `RUNNER_ROUTE_TOKEN`, e.g. in the runner's `.env` file or its
container's environment), so the workflows only name a profile.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `profile` | `default` | Key in the config's `profiles`. Its targets are tried in order. |
| `config` | env `RUNNER_ROUTE_CONFIG` | Path of the JSON config on the runner. |
| `token` | env `RUNNER_ROUTE_TOKEN` | Token that can list the org's self-hosted runners: a fine-grained token with the organization permission *Self-hosted runners: read*, or a classic token with `admin:org`. With `fallback_quota` it also reads the org's billing usage: add the organization permission *Administration: read*, and the token's user must be an org owner. |
| `org` | `github.repository_owner` | Organization whose runners are listed. |

The token is sent only to the GitHub API, in a header file rather than on curl's command
line. It is never logged, and in Actions it is masked.

## Outputs

| Output | Description |
| --- | --- |
| `runner` | JSON for `runs-on`: the chosen target's `labels`, or the config's `fallback`. Read it with `fromJSON(...)`. |
| `target` | The chosen target's name, or `fallback`. |
| `decision` | `idle` (the target has an idle runner), `queue` (every runner of the target is busy and the job waits there; only with `when_busy: "queue"`) or `fallback`. |

The job log says which target was chosen and why each earlier one was skipped:

```
runner-route: profile 'ci' tries: laptop, desktop
  laptop: skipped, its status does not pass the accept rule .power == "ac"
  desktop: chosen
runner-route: target=desktop runner=["self-hosted","desktop-box"] decision=idle
```

## Config

```json
{
  "fallback": "ubuntu-latest",
  "targets": {
    "laptop": {
      "labels": ["self-hosted", "laptop-box"],
      "status": {
        "url": "http://laptop.example.com/status.json",
        "max_age": 120,
        "accept": ".power == \"ac\""
      }
    },
    "desktop": { "labels": ["self-hosted", "desktop-box"] }
  },
  "profiles": {
    "default": ["laptop", "desktop"],
    "ci": ["laptop", "desktop"],
    "image": ["desktop", "laptop"]
  }
}
```

| Field | Description |
| --- | --- |
| `fallback` | Used when no target qualifies: a label (`"ubuntu-latest"`) or a label array (`["ubuntu-24.04-arm"]`). |
| `targets.<name>.labels` | The labels a runner needs, all of them. Also the `runner` output when the target is chosen. |
| `targets.<name>.status` | Optional. An endpoint the route runner can reach that tells whether the machine should take jobs now. |
| `status.url` | `http://` or `https://` URL answering a JSON object with a numeric `time` field (unix seconds). No credentials are sent. |
| `status.max_age` | Seconds; an older `time` means the machine is not taking jobs (asleep, offline). Default `120`. |
| `status.accept` | A jq expression on the status JSON; the target qualifies only when it is exactly `true`. Default `true` (any fresh status). |
| `profiles.<name>` | Target names in the order they are tried. An empty list always gives the fallback. |
| `when_busy` | Optional. `"fallback"` (default) or `"queue"`: what to do when no target has an idle runner. See below. |
| `fallback_quota` | Optional, only with `when_busy: "queue"`: `{"included_usd": <n>, "reserve_usd": <n>}`. See below. |

The config is checked before anything else; all problems of its shape are reported at once.
A profile naming an unknown target and an `accept` rule that is not valid jq are errors too.

### When every target is busy

By default (`"when_busy": "fallback"`) the job goes to the fallback when no target has an
idle runner, as it does when no target is online at all. With `"when_busy": "queue"`
it can wait for a self-hosted runner instead:

1. A target with an idle runner (and a passing status) still wins first, in profile order.
2. Else, if `fallback_quota` is set and the org's GitHub-hosted quota still has room this
   month: the fallback.
3. Else: the target with the most online runners, of those whose status passes; a tie goes
   to profile order. Its runners are all busy, so GitHub queues the job there until one is
   free. `decision` is `queue`.
4. No target has an online runner (or a passing status): the fallback.

Without `fallback_quota`, step 2 never applies: a busy self-hosted target is always
preferred to the fallback while it is online.

```json
{
  "fallback": "ubuntu-latest",
  "when_busy": "queue",
  "fallback_quota": { "included_usd": 12, "reserve_usd": 1.2 },
  "targets": { "...": "..." },
  "profiles": { "...": "..." }
}
```

| Field | Description |
| --- | --- |
| `fallback_quota.included_usd` | The Actions compute your plan includes each month, in USD. GitHub counts it as money, not minutes: GitHub Free includes 12 USD, which is 2000 minutes of standard 2-core Linux (0.006 USD a minute). |
| `fallback_quota.reserve_usd` | Kept free, so jobs already running and the report's delay do not tip the org over its limit. Default `0`. |

The fallback is allowed while *used* < `included_usd` − `reserve_usd`. *Used* is the gross
amount of this month's (UTC) Actions minutes in the org's billing usage report
(`GET /organizations/{org}/settings/billing/usage`), at each SKU's own price (e.g. arm64
Linux 0.005 USD a minute). Minutes of the org's public repositories are left out, since
those are free; a repository the token does not see as public counts. Storage is left
out too. Any error reading the usage or the public repositories counts as no room: a
warning is logged and the job queues. The report needs the token permission above, and
the org must be on GitHub's enhanced billing platform.

```
runner-route: profile 'ci' tries: laptop, desktop
  laptop: skipped, its 2 online runner(s) are busy
  desktop: skipped, its 4 online runner(s) are busy
  hosted quota: 11.1 of 12 USD used this month (reserve 1.2 USD): no room
  all busy; queued on desktop (4 online runner(s))
runner-route: target=desktop runner=["self-hosted","desktop-box"] decision=queue
```

### A status endpoint

The machine (or something next to it) writes a small JSON file every few seconds, and a
web server the route runner can reach serves it:

```json
{ "time": 1766150000, "power": "ac", "network": "office" }
```

`max_age` catches a machine that is asleep or gone: its file stops changing. `accept` holds
the rule, e.g. `.power == "ac"`, or `.power == "ac" and .network != "metered"`. A rule
that errors on the answer (e.g. `test` on a missing field) only skips the target.

## Requirements

The runner that runs the action needs `bash`, `curl` (7.55 or later) and `jq` (1.6 or
later). GitHub's hosted runners and most runner images have them. It also needs to reach
the GitHub API and the status URLs.

## Development

```sh
pnpm nx run runner-route:test   # bash test/run.sh: stubbed API and status endpoints, no network
pnpm nx run runner-route:lint   # shellcheck
```

The tests put a stub `curl` (`test/stub/curl`) on `PATH` that answers from fixture files,
so they run offline on Linux, macOS and Git Bash on Windows. The
[check workflow](../../.github/workflows/runner-route.check.yml) also runs the action
itself against the stub and uses its output as `runs-on`.

Layout: `action.yml` (inputs, outputs, one bash step) → `src/route.sh` (the decision)
→ `src/lib/` (`config.sh` validation, `api.sh` GitHub API calls, `runners.sh` the runner
list, `status.sh` the status endpoint, `target.sh` one target's checks, `quota.sh` the
hosted quota, `log.sh`).

## Releases

Tags `runner-route-v<semver>`. Pin a tag, e.g. `@runner-route-v1.1.0`; a release never
moves an existing tag. Breaking changes to inputs, outputs or the config raise the major
version.

## License

MIT, like the [repository](../../LICENSE).
