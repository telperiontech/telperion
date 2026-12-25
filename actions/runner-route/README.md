# runner-route

A composite GitHub Action that decides **where a later job runs**. It walks an ordered
list of self-hosted runner targets and picks the first one that is free right now. If none
is free, it picks a fallback such as `ubuntu-latest`. The owner can be an organization or
a personal account (see [Owners](#owners)).

A target qualifies when:

1. it has free room: either the owner has a self-hosted runner that is **online**, **not
   busy** and carries **all the target's labels** (from the runner list, all pages, labels
   matched case-insensitively, as GitHub matches them), or, for autoscaled runners, its
   status says so (a `free` rule above 0, see [Autoscaled runners](#autoscaled-runners)), and
2. if the target has a `status` endpoint, that URL answers `200` within 5 seconds with a
   JSON object whose `time` (unix seconds) is at most `max_age` seconds old and on which
   the `accept` jq expression is `true`. If the URL gives no usable status, its
   [backups](#backup-addresses) are asked.

The first qualifying target in the profile's order wins. If none qualifies, the fallback
is used, unless the config says to queue instead (see [When every target is busy](#when-every-target-is-busy)).
An error while checking a target (timeout, HTTP error, bad JSON, stale status, an
`accept` rule that fails on the answer) only means that target is skipped. The action
itself fails only on a missing or invalid config, an unknown profile, an unknown owner,
or a missing or rejected token. When the runner list cannot be fetched for any other reason (network,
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
        uses: telperiontech/telperion/actions/runner-route@runner-route-v1.2.0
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
| `token` | env `RUNNER_ROUTE_TOKEN` | Token that can list the owner's self-hosted runners and, with `fallback_quota`, read its billing usage. See [Owners](#owners) for the permissions. |
| `owner` | `github.repository_owner` | Organization or personal account whose runners are listed. |
| `org` | | Deprecated old name of `owner`, still read when `owner` is empty. |

The token is sent only to the GitHub API, in a header file rather than on curl's command
line. It is never logged, and in Actions it is masked.

## Outputs

| Output | Description |
| --- | --- |
| `runner` | JSON for `runs-on`: the chosen target's `labels`, or the config's `fallback`. Read it with `fromJSON(...)`. |
| `target` | The chosen target's name, or `fallback`. |
| `decision` | `idle` (the target has an idle runner or free capacity), `queue` (every runner of the target is busy and the job waits there; only with `when_busy: "queue"`) or `fallback`. |

The job log says which target was chosen and why each earlier one was skipped:

```
runner-route: acme is an organization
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
| `status.backup_urls` | Optional. An array of further URLs serving the same status, asked in order while `status.url` gives no usable one. See [Backup addresses](#backup-addresses). |
| `status.max_age` | Seconds; an older `time` means the machine is not taking jobs (asleep, offline). Default `120`. |
| `status.accept` | A jq expression on the status JSON; the target qualifies only when it is exactly `true`. Default `true` (any fresh status). |
| `status.free` | Optional. A jq expression on the status JSON giving the number of jobs the machine can start now. When set, the target's room comes from its status instead of the runner list. See [Autoscaled runners](#autoscaled-runners). |
| `status.capacity` | Optional, only with `free`. A jq expression giving how many jobs the machine runs at most, its weight when jobs queue. Default `.capacity`. |
| `profiles.<name>` | Target names in the order they are tried. An empty list always gives the fallback. |
| `when_busy` | Optional. `"fallback"` (default) or `"queue"`: what to do when no target has an idle runner. See below. |
| `fallback_quota` | Optional, only with `when_busy: "queue"`: `{"included_usd": <n>, "reserve_usd": <n>}`. See below. |

The config is checked before anything else; all problems of its shape are reported at once.
A profile naming an unknown target and an `accept`, `free` or `capacity` rule that is not
valid jq are errors too.

### When every target is busy

By default (`"when_busy": "fallback"`) the job goes to the fallback when no target has an
idle runner, as it does when no target is online at all. With `"when_busy": "queue"`
it can wait for a self-hosted runner instead:

1. A target with free room (and a passing status) still wins first, in profile order.
2. Else, if `fallback_quota` is set and the owner's GitHub-hosted quota still has room this
   month: the fallback.
3. Else: the target with the largest weight, of those whose status passes: its number of
   online runners, or for an autoscaled target its `capacity`. A tie goes to profile order.
   The target is full, so GitHub queues the job there until a runner is free. `decision`
   is `queue`.
4. No target has a weight above 0 (or a passing status): the fallback.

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
| `fallback_quota.reserve_usd` | Kept free, so jobs already running and the report's delay do not tip the owner over its limit. Default `0`. |

The fallback is allowed while *used* < `included_usd` − `reserve_usd`. *Used* is the gross
amount of this month's (UTC) Actions minutes in the owner's billing usage report (see
[Owners](#owners)), at each SKU's own price (e.g. arm64 Linux 0.005 USD a minute). Minutes
of the owner's public repositories are left out, since those are free; a repository the
token does not see as public counts. Storage is left out too. Any error reading the usage
or the public repositories counts as no room: a warning is logged and the job queues. The
report needs the token permission below, and the owner must be on GitHub's enhanced
billing platform.

```
runner-route: profile 'ci' tries: laptop, desktop
  laptop: skipped, its 2 online runner(s) are busy
  desktop: skipped, its 4 online runner(s) are busy
  hosted quota: 11.1 of 12 USD used this month (reserve 1.2 USD): no room
  all busy; queued on desktop (4 online runner(s))
runner-route: target=desktop runner=["self-hosted","desktop-box"] decision=queue
```

### Autoscaled runners

With an autoscaler (GitHub runner scale sets and the tools built on them), a runner is
created only once GitHub has assigned a job, so the runner list never shows one waiting
idle. For such a target, let its status report the machine's load and give the target a
`free` rule:

```json
"laptop": {
  "labels": ["self-hosted", "laptop-box"],
  "status": {
    "url": "http://laptop.example.com/status.json",
    "accept": ".power == \"ac\"",
    "free": ".capacity - .busy"
  }
}
```

```json
{ "time": 1766150000, "power": "ac", "busy": 3, "capacity": 8 }
```

The target is free when its status is fresh, `accept` holds and `free` (rounded down) is
above 0; the runner list is not read for it. When every target is full and jobs queue,
its weight is `capacity` (default rule `.capacity`). A status that gives no number for a
rule only skips the target. Targets with and without `free` can be mixed in one profile.

If one machine serves several owners (a scale set each), let `busy` count every owner's
jobs: then each owner's route sees the machine's shared capacity.

### A status endpoint

The machine (or something next to it) writes a small JSON file every few seconds, and a
web server the route runner can reach serves it:

```json
{ "time": 1766150000, "power": "ac", "network": "office" }
```

`max_age` catches a machine that is asleep or gone: its file stops changing. `accept` holds
the rule, e.g. `.power == "ac"`, or `.power == "ac" and .network != "metered"`. A rule
that errors on the answer (e.g. `test` on a missing field) only skips the target.

#### Backup addresses

When one service answers for every machine, it is a single point of failure. `backup_urls`
names other places that serve the same status, e.g. the machine itself:

```json
"status": {
  "url": "http://panel.example.com/status/laptop.json",
  "backup_urls": ["http://laptop.example.com/status.json"],
  "accept": ".power == \"ac\""
}
```

- The next address is asked only when one gives no **usable** status: no answer within 5
  seconds, not `200`, not a JSON object, no numeric `time`, or older than `max_age`.
- The first usable status is final. If `accept` or `free` then rules the target out, no
  other address is asked.
- `max_age`, `accept`, `free` and `capacity` apply to every address, so all of them must
  serve the fields the rules read.
- Each address that hangs costs up to 5 seconds, once per run: at worst 20 seconds for two
  targets with two addresses each.

The log counts the backups from 1 and does not show their URLs:

```
  laptop: status read from backup 1, because its status endpoint did not answer (curl exit 7)
  laptop: chosen
```

Versions up to v1.2.0 ignore `backup_urls` and read only `url`.

## Owners

The action asks `GET /users/{owner}` once whether the owner is an organization or a
personal account, then reads:

| | Organization | Personal account |
| --- | --- | --- |
| Runners | `GET /orgs/{org}/actions/runners` | `GET /repos/{owner}/{repo}/actions/runners` of the workflow's repository (a personal account has no account-wide runners: they register per repository) |
| Billing usage (`fallback_quota`) | `GET /organizations/{org}/settings/billing/usage` | `GET /users/{owner}/settings/billing/usage` |
| Public repositories (left out of the usage) | `GET /orgs/{org}/repos?type=public` | `GET /users/{owner}/repos?type=owner`, those with `private: false` |
| Token | fine-grained: organization permission *Self-hosted runners: read* (classic: `admin:org`); with `fallback_quota` also *Administration: read*, and the token's user must be an org owner | fine-grained, resource owner the account, the repository selected: repository permission *Administration: read*; with `fallback_quota` also the account permission *Plan: read* |

An unknown owner (404) fails the action. If the lookup fails otherwise (network, 5xx), a
warning is logged and the owner is taken as an organization.

GitHub ties each runner to one scope (an organization or a repository), so the route
runner itself is registered per scope too: for each organization or personal repository
that routes jobs, one small route runner (or a few) with that scope's token and the same
label, sharing one config. The workflows stay the same for every owner.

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
list, `owner.sh` the owner's kind and endpoints, `status.sh` the status endpoint,
`target.sh` one target's checks, `quota.sh` the hosted quota, `log.sh`).

## Releases

Tags `runner-route-v<semver>`. Pin a tag, e.g. `@runner-route-v1.2.0`; a release never
moves an existing tag. Breaking changes to inputs, outputs or the config raise the major
version.

## License

MIT, like the [repository](../../LICENSE).
