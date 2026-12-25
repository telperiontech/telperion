# Switchyard design

Switchyard is a small self-hosted panel for people who run GitHub Actions jobs on a few machines of
their own. It shows what runs where right now, what waits, and how well the machines are used. It
also gives [`runner-route`](../../actions/runner-route) the machine status it routes by. In a
railway switchyard, trains are sorted onto the right track; the name is a working name.

This is the design. The [roadmap](ROADMAP.md) lists the phases.

## Why another runner dashboard

Most dashboards read GitHub's runner list. That list does not answer the questions of a small,
mixed setup:

- **An autoscaler leaves the list empty.** With runner scale sets a runner exists only while its job
  runs, so an idle machine with room for eight jobs looks the same as a machine that is off.
- **A runner's name may not name its machine.** Just-in-time runners are called things like
  `runner-8f7ba390` on every machine.
- **GitHub does not know the machine.** A laptop on battery is online, but should take no jobs.
- **Several owners share one machine.** An organization and a personal account are two unrelated
  runner lists, but one capacity.

So Switchyard asks the machines about capacity, asks GitHub about jobs, and joins the two.

## Goals and limits

- **Three questions, one page.** What runs where now? What waits, and for how long? How busy were
  the machines, and how often did jobs fail?
- **Reads only.** It never starts, stops or registers runners (that is the autoscaler's job), never
  re-runs a job and has no write permission at GitHub.
- **Never guesses.** A job that cannot be tied to one machine is shown as such.
- **Small.** One static Go binary, SQLite, no Redis or Postgres; it shares a 1 GB VM with other
  services. Target: < 64 MB RSS idle, checked in CI as Beacon's is.
- **Rebuildable from git.** Machines come from a YAML file. Losing the database loses history only.
- **Not built:** CI log viewing, failure analysis, runner management, its own notification channels
  (it has `/metrics`; Alertmanager does the rest), user roles.

## Overview

```mermaid
flowchart LR
  subgraph machines
    laptop["laptop<br/>autoscaler + agent"]
    desktop["desktop<br/>autoscaler + agent"]
  end
  subgraph server["always-on server"]
    yard[Switchyard]
    route[route runner<br/>runner-route]
  end
  github[(GitHub API)]
  browser([browser])

  laptop -- "report, every 15 s" --> yard
  desktop -- "report, every 15 s" --> yard
  yard -- "runs and jobs" --> github
  route -- "GET /status/laptop.json" --> yard
  browser --> yard
```

The agent connects out. A machine behind NAT or on a travelling laptop needs no open port and no
tunnel.

## Agent

A program of its own, `switchyard-agent`: a laptop does not need the server's UI and database. It is
built from the same Go module and released under the same tag, so the two always match. Every 15 s
it posts one report:

```json
{ "power": "ac", "busy": 3, "capacity": 8, "version": "0.1.0" }
```

| Setting | What |
| --- | --- |
| `SWITCHYARD_URL` | The server's agent address |
| `SWITCHYARD_AGENT_TOKEN[_FILE]` | This machine's token; it also says which machine is reporting |
| `SWITCHYARD_RUNSCALER_URL` | [runscaler](https://github.com/ysya/runscaler)'s `/healthz`: `capacity.in_use` and `capacity.limit` |

- **Capacity** has one source in the first version, runscaler. It counts jobs of every owner. If it
  does not answer, the agent reports 0 of 0, so nothing is routed to the machine. Other autoscalers
  are further implementations of one small Go interface.
- **Power** is read from the operating system: `pmset` on macOS, `/sys/class/power_supply` on Linux,
  `GetSystemPowerStatus` on Windows. A machine without a battery reports `ac`. If it cannot be read
  the agent reports `unknown`, which no `.power == "ac"` rule accepts.
- **Retry.** After a failed report it waits 1, 2, 4, 8 and then at most 15 s, and measures again, so
  a late report is never an old one.
- **`switchyard-agent check`** prints the report once and sends nothing, to try the settings.
- **Packaging.** In a container it cannot see a macOS or Windows host's power state. So a release
  also has plain agent binaries (macOS, Linux, Windows). The container image holds both programs, for
  machines where the agent may run in a container.

## Jobs from GitHub

**Access is a read-only GitHub App** (Actions: read, Metadata: read). **The repos it is installed on
are the repos Switchyard watches**, so there is no second list to keep. No personal token that
expires, no self-hosted-runner or administration permission.

**The config has one entry per account** (owner, App, key), and only that owner's installation is
read. The first plan was one App for all accounts, but a private App can only be installed on the
account that owns it. An organization and a personal account would need a public App, which anybody
can install, and strangers' repos must never show up. So each account has its own private App. Two
entries may still name the same App; an installation on an account that is not listed is ignored.
Accounts are read independently: each has its own rate limit, and one that fails stops no other.

GitHub has no endpoint that lists jobs across repos, so each repo is polled:

| Poll | When | Request |
| --- | --- | --- |
| Newest runs | every 60 s; every 15 s while the repo has unfinished runs | `/actions/runs?per_page=100` |
| Jobs of a run | every 15 s while it is unfinished, once more after it finished; every 5 min if nothing happened in it for 10 min | `/actions/runs/{id}/jobs?filter=all` |
| Re-runs of old runs | every 5 min | `/actions/runs?status=queued` and `in_progress` |
| Installed repos | every 10 min; every minute while the App has no access | `/installation/repositories` |

- **Agents make it faster.** When a machine's `busy` goes up, all repos are polled at once instead
  of at their next turn. Repos polled in the last 5 s are left out, and so are all while the
  budget is low.
- **Cost.** Requests are conditional (`ETag`); GitHub does not count an authorized `304` against
  the rate limit. Even if every answer were new, 20 quiet repos cost about 1,700 requests of the
  5,000 an hour. Intervals stretch as the remaining budget shrinks. Requests of one account go out
  one after the other, as GitHub asks for.
- **Webhooks are not needed.** They want a public address, and GitHub does not redeliver failed
  ones, so polling would stay anyway. They can come later, only to wake a poll.
- **First start** reads the last `history_days`, one day per query, because a filtered list stops at
  1,000 results. The newest come first, over all repos. After a burst of 600 requests it is slowed
  to one every 2 s, and it rests while the budget is low, so the live polls always have room. A
  restart goes on where it was.
- **Failures.** A repo or run that cannot be read is tried again after 15 s, then after twice as long
  each time, up to 2 min; the others go on. The page names it once that has lasted 2 min.
- **All attempts of a run are read** (`filter=all`), since a re-run can begin and end between two
  polls. When only failed jobs are run again, GitHub copies the others into the new attempt with new
  ids. A copy was created after it had completed; those are dropped, or jobs would count twice.
- **A finished run can keep unfinished jobs** at GitHub. After five more tries they are closed as
  `stale`, so they do not wait in the queue forever.

### Which machine ran a job

Each machine is declared with its runner labels. A self-hosted job belongs to a machine when the
machine has **all** the job's labels, as in GitHub's own matching:

- exactly one machine → that machine;
- none, or more than one → "unknown machine", listed separately;
- runner group `GitHub Actions` → GitHub-hosted. A queued job has no runner group yet; without the
  `self-hosted` label it is shown as GitHub-hosted.

This needs one label per machine, which `runner-route` setups already have. The runner's name is
shown but not used. The machine is worked out when read, not stored, so fixing a label in the YAML
also fixes the history.

A machine's `busy` can be higher than the jobs listed under it: it also counts repos the App is not
installed on. The page then says "3 busy, 2 visible".

## Status for runner-route

`GET /status/<machine>.json` answers what `runner-route` already reads, so the action needs no
change, only another `status.url`:

```json
{ "time": 1766150000, "power": "ac", "busy": 3, "capacity": 8 }
```

`time` is when the **server** received the last report, so a wrong clock on a machine does not
matter. When reports stop, `time` stays and `max_age` takes the machine out. A machine that never reported gets
`404`. What it offers comes [with it](#status-and-memory).

**This makes Switchyard part of the build path.** While it is down, `runner-route` asks the target's
`status.backup_urls`, e.g. the status a machine publishes itself. Without a backup that answers, no
target passes and `runner-route` uses its fallback, which may cost GitHub-hosted minutes. Therefore:

- each target should name a backup that serves the same fields. It is also asked on a `404` or an old
  `time`, but not when Switchyard says that a machine is full or on battery;
- it runs next to the route runner, so the two are usually up or down together;
- the status comes from memory and does not depend on GitHub or on a database read;
- `/healthz` does not look at the database either, so a full disk does not restart a server that can
  still answer;
- after a restart it is complete at once, and fresh again within one report interval (15 s);
- moving `runner-route` over is its own phase, after the panel has proved stable.

The JSON is the only contract between the two. `runner-route` keeps working without Switchyard, and
Switchyard's tests run the real action from `actions/runner-route` against its status answers.

## Platforms (0.3)

A CI job can say what it needs (`linux`, `android`, `xcode`), a machine says what it offers, and
[`runner-route`](../../actions/runner-route/README.md#the-decision)
matches the two. Switchyard carries the offers from the machine to the action, remembers them while
the machine is off, and shows them. It does not choose: the order, the hosted runners and their
price are the action's, so routing also works without Switchyard.

A new platform is an image and a declaration on its machine. Neither project has a list of names.

### Declared on the machine

A **group** is a set of runners with one image and one label. The agent reads the machine's groups
from a file of its own, next to the autoscaler's config, where the image is chosen:

```yaml
# SWITCHYARD_GROUPS=/etc/switchyard/groups.yaml
groups:
  linux:
    label: desktop-box
    offers: [linux, amd64]
    limit: 8
    scale_sets:                       # the autoscaler's name for it: whom it serves
      desktop-box: alice/app
      desktop-box-your-org: your-org
  android:
    label: desktop-box-android
    offers: [linux, amd64, android]
    limit: 2
    scale_sets:
      desktop-box-android-your-org: your-org
```

| Key | Meaning |
| --- | --- |
| `label` | What jobs ask for, together with `self-hosted`. The scale sets must have exactly these two labels. |
| `offers` | Plain names, matched exactly |
| `limit` | Optional: jobs at a time, over all its scale sets. The autoscaler does not report its own `max-runners`, so it is repeated here. macOS allows 2 guests per machine. |
| `scale_sets` | Every scale set of the group and the organization or repository it is registered at. A group may serve fewer owners than its machine. |

It is read at the start; a mistake stops the agent with every problem listed, and
`switchyard-agent check` shows the result. Without `SWITCHYARD_GROUPS` the agent reports what it does
without groups. The file is not part of the autoscaler's config, which warns about keys it does not know.

A report then also has:

```json
{ "power": "ac", "busy": 3, "capacity": 8, "version": "0.3.0",
  "groups": [
    { "name": "linux", "label": "desktop-box", "offers": ["linux", "amd64"], "busy": 3, "limit": 8,
      "serves": [{ "scope": "alice/app", "ready": true }, { "scope": "your-org", "ready": true }] },
    { "name": "android", "label": "desktop-box-android", "offers": ["linux", "amd64", "android"], "busy": 0, "limit": 2,
      "serves": [{ "scope": "your-org", "ready": true }] }
  ] }
```

- `busy` is the scale sets' `busy` + `provisioning`: a runner that is starting has its job already.
- `ready` is the scale set's connection to GitHub. A scale set the autoscaler does not know is not
  ready, and the agent logs it.
- If the autoscaler does not answer, the groups are still reported, with nothing ready: what a machine
  offers does not depend on whether it works right now.
- Servers up to 0.2 refuse a report above 4,096 bytes and ignore fields they do not know. The agent
  refuses a file whose report could be larger, so it can always be updated before the server.

### Which labels a machine may report

A token must not be able to send other machines' jobs, or jobs for other labels, to its machine.

- A machine's **own labels** are those in its config, except `self-hosted`, that no other machine
  has. A reported label counts if it is an own label, or one followed by `-` and more
  (`desktop-box`, `desktop-box-android`), ignoring case.
- Another label is **refused**: the group is left out of the status, logged once, and shown on the
  card with the reason. The rest of the report counts.
- The config is refused at the start if one machine's own label is another's plus `-` and more
  (`desktop` and `desktop-box`), routers included. So every label belongs to one machine at most.

`internal/match` uses the same rule instead of the last report: `desktop-box-anything` is a job of the
desktop. It holds for groups that have been removed, for old jobs and after a restart, and the
machine is still worked out from the config alone. Without groups nothing changes.

### Status and memory

`/status/<machine>.json` has `groups`, in the
[form the action reads](../../actions/runner-route/README.md#groups-in-a-status): instead of `label`
it has `labels`, ready for `runs-on`. A machine whose agent reports no groups has no such key.

The **last report** of each machine is kept in the database (`machine_reports`: machine, received,
report) and loaded at the start. It is written once a minute and at shutdown, on the recorder's
goroutine; status answers still come from memory. So after a restart the status is
there at once, with the `time` of the last report the database knows. After a crash that is up to a
minute too old, never too new, and `max_age` keeps its meaning. A machine that is not in the config is
forgotten: `404`, and its report is deleted at the next start, so no job waits for it.

| Machine | Status |
| --- | --- |
| up | `200`, fresh `time`, groups |
| off | `200`, old `time`, the groups as last reported: offered, but off |
| never reported, or not in the config | `404`: nothing is known |

runner-route 1.2 and 1.3 treat an old `time` like a `404`. What changes for them is only the moment
after a restart: a report from less than `max_age` ago is used, where they got a `404` until now.

### The agent's status file

While the server is down nothing answers for the machines. A backup that has only totals keeps routing
going but does not know what a machine offers, unless the action's config repeats it. So the agent can
also **keep its report in a file** (`SWITCHYARD_STATUS_FILE`), in the form the server answers it: `labels`
instead of `label`, and `time` from the machine's own clock. It is written before each report is sent, so also while the server does not
answer, and replaced by a rename. Any web server on the machine serves it as `backup_urls`.

The file has every declared group, also one whose label the server refuses: the rule needs the config of all
machines, which the agent does not have. The file is only read from an address that the action's config
names for this machine.

### Decisions of runner-route

`POST /decisions` on the internal listener takes the
[action's decision](../../actions/runner-route/README.md#reporting-the-decision) and answers `204`.
Anybody who reaches that listener can post, so it is **display only**: no status, metric or match uses
it. At most 4 KB, 5 a second over all senders after a burst of 50 (else `429`), each field with a
length limit, control characters refused. The last 500 are kept in memory only; losing them loses a
hint.

### Why a job waits

For a queued job the server works out the reason from what it knows itself: the job's label → machine
and group → state.

| Reason | When |
| --- | --- |
| No group of desktop has the labels … | a typo, or a group that was removed |
| desktop is offline, last report … | no report; the job starts when it is back |
| The autoscaler on desktop does not answer, or allows no jobs | 0 of 0 slots |
| android of desktop is not ready for your-org/app | the scale set for the job's owner is not connected, or there is none |
| All 2 android slots of desktop are busy | the group is full |
| All 8 slots of desktop are busy | the machine is full |
| laptop reports the label …, which is not its own | a refused label |
| Its labels fit none of the machines, or more than one | no machine is known for it |
| (none) | there is room: GitHub is about to start it, or the server has just started |

Below it, if a decision with the same repo, run and labels is known, is what `runner-route` said,
marked as its words, e.g. "runner-route: needs linux, android; all busy; queued on desktop/android (capacity 2)".

The machine card lists its groups: offers, `1 of 2 busy`, a group that is not ready, a refused label.
An offline machine shows the remembered ones as "Offers when it is back".

### What was checked at GitHub (2026-12-25)

- **Labels of scale sets.** A runner must have all labels of the job, and may have more: that is
  documented for [self-hosted runners](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/use-in-a-workflow).
  The [scale set client](https://github.com/actions/scaleset#readme) says scale sets are matched "just
  like regular self-hosted runners". No source has an example of a job with fewer labels than the set, or
  says which of two fitting sets gets it. So a plain job may land on an Android set that also carries the
  plain label: **groups never share a label besides `self-hosted`.**
- **Labels cannot be changed** on an existing scale set: the update answers 200 and does nothing
  ([scaleset#140](https://github.com/actions/scaleset/issues/140), open). A new group is a new scale set.
- **Prices** ([list](https://docs.github.com/en/billing/reference/actions-runner-pricing)): Linux 2-core 0.006, Linux arm64 0.005,
  Windows 0.010, macOS 0.062 USD a minute. Standard runners are free for public repositories, larger ones are not.
- **A machine that is off:** a job waits in GitHub's queue for its scale set, which must stay registered. runscaler never
  removes its scale sets when it stops, only on an explicit `runner scaleset delete`; jobs that were assigned meanwhile are
  picked up once it connects again (read in the source of 0.26.2). GitHub fails a job after 24 hours in the queue. Not checked
  live yet.
- **Hosted images:** `ubuntu-24.04` has the Android SDK, so the hosted Linux runner can offer `android`. The
  macOS images have it too, and several Xcode versions each.

## Listeners

| Port | For | Reachable by |
| --- | --- | --- |
| `:7800` agents | `POST /agent/v1/report` | the machines, through the HTTPS proxy |
| `:7801` admin | UI, JSON API, SSE | the browser, through the HTTPS proxy |
| `:7802` internal | `/status/*.json`, `/metrics`, `/healthz`; planned: `POST /decisions` | the same host or network only |

`/status` has no login, because `runner-route` sends no credentials. That is why it has its own
listener, which is never published.

## Config

```yaml
github:
  - owner: your-org
    app_id: 123456
    private_key_file: /run/secrets/github-your-org.pem
  - owner: alice
    app_id: 234567
    private_key_file: /run/secrets/github-alice.pem

machines:
  laptop:
    labels: [self-hosted, laptop-box]
    token_env: LAPTOP_TOKEN
  desktop:
    labels: [self-hosted, desktop-box]
    token_env: DESKTOP_TOKEN
  router:
    labels: [self-hosted, router]
    role: router   # no agent, no token

history_days: 30
```

The file is `SWITCHYARD_CONFIG` (`/config/switchyard.yaml`). Applied at start; a mistake stops the
start with every problem listed. Secrets are references (`*_env`, `*_file`), never values. Two
machines whose labels cover each other are an error, since their jobs could not be told apart. A
machine cannot be called `hosted` or `unknown`: the filters and metrics use these for jobs without a
machine. Without `github` there are no jobs, and everything else works.

## Data model

SQLite, one file in `/data`:

- `jobs`: id, run id and attempt, repo, workflow, name, branch, labels, runner name and group,
  status, conclusion, created / started / completed, URL. Upserted by job id.
- `runs`: id, repo, attempt, created, updated, and how far it was read (going on, jobs not read yet,
  done). So a restart neither forgets a run that was going on nor reads finished ones again.
- `machine_states`: machine, since, until, online, power, busy, capacity. A new row only when
  something changed, not one per report. `until` of the current row moves on every minute, so a gap
  between two rows means the server itself was down. A machine's time online survives such a gap of
  up to a minute.
- `repos`: id, name, last successful poll, the day back to which its runs were listed.

Rows older than `history_days` are deleted daily. A machine is offline after 60 s without a report.
In the first 60 s after a start, a machine that was not heard from yet is `waiting`: neither online
nor offline, without a row and without a `_online` sample, so a restart looks like no outage.

### Numbers

| Number | Definition |
| --- | --- |
| Wait | started − created of a job; median and the slowest 5% |
| Duration | completed − started |
| Use | busy slot-time ÷ available slot-time (`capacity` while online), from `machine_states` |
| Failure rate | `failure` and `timed_out` ÷ finished jobs, without cancelled and skipped |

Over 1, 7 or 30 days before now, for all, per machine and per repo:

- **Jobs count whole, in the period in which they ended.** One that began before it is in it with its
  full wait and duration. Wait and duration are of the jobs that a runner took. "The slowest 5%" is
  the time at which they begin; with fewer than 20 jobs that is the slowest one.
- **Machine states count with their part inside the period.** The current state lasts until now.
- **Time without a row is unknown,** neither available nor idle: the server did not run, or the
  machine was not known yet. Offline time is known, but has no slots. The page says how much of the
  known time a machine was online.
- **Use is not capped.** It is above 100% when an autoscaler's limit is lowered while jobs run.
- Jobs on GitHub-hosted or unknown machines, and those that never got a runner, have rows of their
  own below the machines, without use. A machine that is no longer in the config has none; its jobs
  are on an unknown machine.
- **The page says what is missing:** a history that is kept for less than the period, machines first
  recorded within it, and old runs that are still being read.

The states are summed up in SQL and the jobs read one by one, so a month never is in memory as a
whole.

Jobs of `runner-route` itself are short and would hide the rest. The route runner is declared as a
machine with `role: router`: it needs no agent, and its jobs are left out of the totals.

## UI

One Angular app (zoneless, signals), embedded in the binary like Beacon's, with live updates over
SSE. Tailwind v4 with a `@telperion/palette` theme, `@telperion/ng-pack` (`fetcher-signal`,
`sse-client`), `@telperion/ng-ui/pager`, `@telperion/elements` (`date` for live ages, `icon`,
`button`).

1. **Now.** A card per machine: online or since when not, power, a slot bar (3 of 8), its running
   jobs with their age. Below: the queue, longest wait first, with the labels each job waits for.
   Then GitHub-hosted and unknown-machine jobs, if any.
2. **History.** Finished jobs, filtered by repo, machine and result; each links to GitHub.
3. **Use.** Per machine and per repo over 1, 7 or 30 days: use, jobs and how long they ran, wait,
   duration, failure rate. Read again every minute. Without `github` it has the machines' use only.

If GitHub cannot be reached, the page says how old the job data is and keeps showing the machines.

## Security

- **Login:** one admin password with go-kit's `session`, as in frp-gate and Beacon.
- **Agent tokens:** one per machine, compared in constant time. Each machine is rate limited
  (`ratelimit`), and an unknown token waits a second for its answer (`apitoken`). A stolen one can
  only fake that machine's status; with platforms, also what it offers, but only
  [under its own labels](#which-labels-a-machine-may-report).
- **Private repo names** are in the UI, so nothing but `/login` is served without a session.
  `/metrics` has machine labels only, no repo names.
- **No Docker socket** on the server or in the agent.

## Metrics

`switchyard_machine_online`, `_busy`, `_capacity` (by machine, the last two only while it is
online); `switchyard_jobs_queued` and `switchyard_oldest_queued_seconds` (by machine, `hosted` or
`unknown`; 0 when none waits); `switchyard_jobs_total` (by machine and conclusion, since the server's
start, without the router's); `switchyard_github_last_success_seconds` (of the account where that is
longest ago). The README has example alert rules: a job waits too long,
a machine is gone, GitHub data is stale.

## Code

```
apps/switchyard/
  cmd/switchyard      the server; commands: serve (default), healthcheck, backup
  cmd/switchyard-agent  the agent
  internal/agent      capacity source, power per OS, report loop
  internal/machines   last report per machine, online rule, status JSON
  internal/github     one account's repos, runs and jobs; githubtest is a made-up GitHub
  internal/collect    poll schedule, wake-up, first read
  internal/jobs       the unfinished jobs, in memory
  internal/match      job labels → machine
  internal/notify     tells the event streams that something changed
  internal/stats      the numbers above
  internal/config     YAML
  internal/store      SQLite, migrations
  internal/api        JSON API, SSE
  internal/metrics    /metrics
  internal/demo       made-up machines and jobs
  internal/web        embedded UI
  ui/                 Angular app (Nx project switchyard-ui)
  test/contract       the real runner-route against the status answers
  test/fakegithub     serves githubtest to a running server
  test/fakehistory    a busy month in a database, for the memory check
  test/rss            memory check
  examples/           compose file, config, agent as a service
```

go-kit gives `apitoken`, `envx`, `httpserver`, `health`, `session`, `ratelimit`, `sqlitex`,
`promtext`, `spa`, and for GitHub `githubapp` (App tokens) and `httpclient` (ETags, rate-limit
budget), which Beacon uses too.

## Open questions

1. **Name.** Switchyard is a common word; check the registries before the first release.
2. **Fixed runners without an autoscaler.** They need GitHub's runner list, and with it a permission
   the App does not ask for now. Wait for someone who needs it.
