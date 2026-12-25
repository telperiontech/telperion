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

## Needs and offers (design for 1.4.0, not released)

A job says **what it needs**; each group of runners says **what it offers**; the action matches the
two. A profile stays what it is: an order of preference between targets.

```yaml
- id: route
  uses: telperiontech/telperion/actions/runner-route@runner-route-v1.4.0
  with:
    profile: ci
    needs: linux android
```

- `needs` holds one or more names, separated by spaces, commas or line breaks. Without it a job
  needs `linux`, so existing workflows change only the version they pin.
- Names are plain (`a-z`, `0-9`, `.`, `_`, `-`) and match exactly. There is no version comparison: a
  group that should match both `xcode` and `xcode-27` offers both.
- `needs` is the whole list. `android` alone also matches a macOS machine that has the Android SDK;
  a job with Linux steps asks for `linux android`.

### Where offers come from

A target is a machine. It has one or more **groups**: runners with the same image and the same
label. The action reads them from the first place that has them:

1. the target's status (`groups` in the answer, [below](#groups-in-a-status)), from any of its addresses and **however old**
   the answer is: `max_age` decides whether the machine is up, not what it offers;
2. `targets.<name>.groups` in the config: for a setup without Switchyard, and for the time it is down;
3. else one group with the target's own `labels` that offers `linux`. This is today's meaning of a
   target.

All three become one list before anything is chosen, and so do the GitHub-hosted runners:

```json
{ "target": "desktop", "group": "android", "runs_on": ["self-hosted", "desktop-box-android"],
  "offers": ["linux", "amd64", "android"], "state": "free", "limit": 2 }
```

A group's room is `min(group limit − group busy, the machine's free rule)`; a part that is not known
does not limit. For a target without a `free` rule or reported groups, it is the number of idle
runners with the group's labels, from the runner list.

### Config

All new keys are ignored by v1.0.0 to v1.3.0, so one file serves old and new versions.

```json
{
  "fallback": "ubuntu-latest",
  "when_busy": "queue",
  "fallback_quota": { "included_usd": 12, "reserve_usd": 1.2 },
  "hosted": {
    "linux": { "runs_on": "ubuntu-latest", "offers": ["linux", "amd64", "android"], "usd_per_minute": 0.006 },
    "macos": { "runs_on": "macos-26", "offers": ["macos", "arm64", "xcode", "xcode-26"], "usd_per_minute": 0.062 }
  },
  "report_url": "http://panel.example.com/decisions",
  "targets": {
    "desktop": {
      "labels": ["self-hosted", "desktop-box"],
      "status": { "url": "http://panel.example.com/status/desktop.json", "free": ".capacity - .busy" },
      "groups": [
        { "name": "linux", "labels": ["self-hosted", "desktop-box"], "offers": ["linux", "amd64"] },
        { "name": "android", "labels": ["self-hosted", "desktop-box-android"], "offers": ["linux", "amd64", "android"] }
      ]
    }
  },
  "profiles": { "default": ["desktop"] }
}
```

| Field | Description |
| --- | --- |
| `hosted.<name>` | A GitHub-hosted runner: `runs_on` (a label or an array), `offers`, `usd_per_minute`. Every profile may use every one of them. Default: one target named `fallback`, made from `fallback`, that offers `linux`. |
| `targets.<name>.groups` | Optional. `name`, `labels`, `offers`, and optionally `limit` (jobs at a time). Used while no status has groups. |
| `report_url` | Optional. Where the decision is posted, see [below](#reporting-the-decision). |
| `fallback`, `targets.<name>.labels` | Still required. Older versions read them. |

- A machine with **no** Linux group (macOS only) needs its `groups` in the config as well: without
  them, and with no status, rule 3 would take it for a Linux machine. Do not put it into a profile
  that v1.3.0 or older still uses.
- `hosted` is for GitHub's standard runners. Larger runners cost money for public repositories too,
  which the quota rule below does not know.

### The decision

Groups and hosted targets that do not offer **every** need are out. So are groups with no scale set
for the workflow's owner or repository (`serves`, below). Each remaining group is in one state:

| State | When |
| --- | --- |
| `free` | the status is fresh and passes `accept`, the group's scale set for this owner is ready, and there is room |
| `busy` | the same, without room |
| `off` | no address gives a fresh status, or the autoscaler or its scale set is not ready, or no runner is online |
| `refused` | the status is fresh, but `accept` is not true (e.g. on battery) |

The first row with a candidate wins:

| # | Candidate | `decision` |
| --- | --- | --- |
| 1 | a `free` group | `idle` |
| 2 | a hosted target, if it has room | `fallback` |
| 3 | a `busy` group | `queue` |
| 4 | an `off` group: the job waits until the machine is back. GitHub fails a job that was queued for 24 hours | `queue` |
| 5 | a `refused` group, with a warning: its autoscaler still takes the job, so it runs there at once | `queue` |
| 6 | a hosted target without room, with a warning: GitHub may refuse to start the job | `fallback` |
| 7 | nothing offers the needs: **the action fails** and names the missing need | |

- **Between groups in one row:** the fewest offers that were not asked for, so an ordinary job takes
  an Android runner only when no plain one is in that row; in rows 3 to 5 then the highest `limit`,
  as today; then profile order.
- **Between hosted targets:** the cheapest, then the fewest offers not asked for, then their order in
  the config.
- **Hosted room** is `fallback_quota`, asked only when row 1 has nothing. An unreadable quota counts
  as no room, as today. For a public repository there is always room, since standard runners are free
  there: `GET /repos/{owner}/{repo}` has to answer `private: false`, everything else counts as
  private.
- **Without `fallback_quota`** the quota is not known. With `when_busy: "fallback"` there is always
  room. With `"queue"`, row 2 moves behind row 3: as today, a busy machine is preferred to a hosted
  runner, and a hosted runner to a machine that is off.
- **A Linux job never fails for missing knowledge.** Rule 3 above and the default hosted target both
  offer `linux`. A job with other needs fails when nobody is known to offer them; the message says
  when that is because a target could not be read.

| Example | Needs | Result |
| --- | --- | --- |
| laptop and desktop free, profile `laptop, desktop` | `linux` | laptop |
| desktop's plain group full, its Android group has room | `linux` | desktop, Android group |
| Android group full, quota has room | `linux android` | hosted `linux` |
| Android group full, quota used up | `linux android` | queue on the Android group |
| everything off, quota used up | `linux` | queue on the first machine (today: a hosted job that fails) |
| laptop off, hosted has no `xcode` | `xcode` | queue on the laptop |
| nobody offers it | `xcode-99` | fails: `nothing offers "xcode-99"` and the list of what is offered |

Because the number of extra offers comes before profile order, groups that are meant to be equal must
offer equally much: `linux, arm64` and `linux, amd64` are equal, `linux, arm64, docker` is not.

### Outputs

`runner` as before. `target` is the target's name, or that of the hosted target (`fallback` when
`hosted` is not configured). `decision` keeps its three values; `fallback` means any GitHub-hosted
runner. New: `group`, the chosen group's name, empty for a hosted one.

### Groups in a status

A status may have `groups`, next to the fields the rules read. Switchyard sends them; a machine's own
status file can carry the same, and then the config needs none:

```json
{
  "time": 1766150000, "power": "ac", "busy": 3, "capacity": 8,
  "groups": [
    { "name": "linux", "labels": ["self-hosted", "desktop-box"], "offers": ["linux", "amd64"],
      "busy": 3, "limit": 8,
      "serves": [{ "scope": "your-org", "ready": true }, { "scope": "alice/app", "ready": true }] },
    { "name": "android", "labels": ["self-hosted", "desktop-box-android"], "offers": ["linux", "amd64", "android"],
      "busy": 0, "limit": 2, "serves": [{ "scope": "your-org", "ready": true }] }
  ]
}
```

Only `name`, `labels` and `offers` are required. `serves` lists the organizations and repositories
the group has a scale set for; without it the group serves everyone. A group that `alice/app` has no
scale set for would leave its job queued until GitHub gives up. When a status has groups, `free`
defaults to `.capacity - .busy`.

All targets are read at the same time, since the best match may be the last one: at worst 5 seconds
per address of one target.

### Reporting the decision

With `report_url`, the action posts what it decided, also when it fails:

```json
{ "repo": "your-org/app", "run_id": 123, "run_attempt": 1, "profile": "ci", "needs": ["linux", "android"],
  "target": "desktop", "group": "android", "runner": ["self-hosted", "desktop-box-android"],
  "decision": "queue", "reason": "its 2 slots are busy; hosted quota: no room" }
```

It waits 2 seconds at most and sends no token. A failure is one line in the log and changes nothing.

### Why this is a minor version

Inputs, outputs and the config keep their meaning, and new keys are optional. With an unchanged
config two results differ, both on purpose: with `when_busy: "queue"` and a used-up quota a job waits
for a machine that is off instead of going to a hosted runner that does not start, and the quota is
asked in that case too; and a public repository no longer queues because of the quota.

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
