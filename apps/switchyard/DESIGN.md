# Switchyard design

Switchyard is a small self-hosted panel for people who run GitHub Actions jobs on a few machines of
their own. It shows what runs where right now, what waits, and how well the machines are used. It
also gives [`runner-route`](../../actions/runner-route) the machine status it routes by. In a
railway switchyard, trains are sorted onto the right track; the name is a working name.

This is the design plan. Phases 1 (machines) and 2 (jobs from GitHub) are released, and the use page
of phase 3 is built; the switch of `runner-route` is not. The [roadmap](ROADMAP.md) lists the phases.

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
matter. When reports stop, `time` stays and `max_age` takes the machine out. A machine that has not
reported since the server started gets `404`.

**This makes Switchyard part of the build path.** While it is down, `runner-route` asks the target's
`status.backup_urls`, e.g. the status a machine publishes itself. Without a backup that answers, no
target passes and `runner-route` uses its fallback, which may cost GitHub-hosted minutes. Therefore:

- each target should name a backup that serves the same fields. It is also asked on a `404` or an old
  `time`, but not when Switchyard says that a machine is full or on battery;
- it runs next to the route runner, so the two are usually up or down together;
- the status comes from memory and does not depend on GitHub or on a database read;
- `/healthz` does not look at the database either, so a full disk does not restart a server that can
  still answer;
- after a restart it is complete again within one report interval (15 s);
- moving `runner-route` over is its own phase, after the panel has proved stable.

The JSON is the only contract between the two. `runner-route` keeps working without Switchyard, and
Switchyard's tests run the real action from `actions/runner-route` against its status answers.

## Listeners

| Port | For | Reachable by |
| --- | --- | --- |
| `:7800` agents | `POST /agent/v1/report` | the machines, through the HTTPS proxy |
| `:7801` admin | UI, JSON API, SSE | the browser, through the HTTPS proxy |
| `:7802` internal | `/status/*.json`, `/metrics`, `/healthz` | the same host or network only |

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
  only fake that machine's status.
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
2. **Why a job went where it went.** The reason is only in the route job's log. `runner-route` could
   post its decision to the internal listener (optional input, a new minor version). Phase 4.
3. **Fixed runners without an autoscaler.** They need GitHub's runner list, and with it a permission
   the App does not ask for now. Wait for someone who needs it.
