# Switchyard

A small self-hosted panel for people who run GitHub Actions jobs on a few machines of their own. It
shows which machine is up, how full it is, which jobs run on it, what waits for a runner and what
ran before, live, and how well the machines were used over 1, 7 or 30 days. It also serves the machine
status that [`runner-route`](../../actions/runner-route) routes jobs by: whether a machine has room, and what it
offers (`linux`, `android`, `xcode`). See the
[design](DESIGN.md) and the [roadmap](ROADMAP.md).

There are two programs, released together under one tag:

- **`switchyard`**, the server: one Go binary with the UI inside, and a SQLite file. It needs
  about 12 MB of memory for the machines alone, and about 20 MB with the jobs of 15 repos.
- **`switchyard-agent`**, on each machine: reads the busy job slots from
  [runscaler](https://github.com/ysya/runscaler) and the power state from the operating system, and
  reports them every 15 s, with [what the machine offers](#what-a-machine-offers). It connects out, so the
  machine needs no open port.

## Try it

Demo mode has made-up machines and jobs, and needs no config:

```sh
docker run --rm -p 127.0.0.1:7801:7801 \
  -e SWITCHYARD_DEMO=true -e SWITCHYARD_ADMIN_PASSWORD=change-me-please \
  ghcr.io/telperiontech/switchyard:latest
```

Open <http://localhost:7801> and log in with that password.

## Server

[`examples/`](examples) has Switchyard behind Caddy: [`compose.yml`](examples/compose.yml),
[`Caddyfile`](examples/Caddyfile), [`switchyard.yaml`](examples/switchyard.yaml) and
[`.env.example`](examples/.env.example).

| Port | Listener | Serves | Reachable by |
| --- | --- | --- | --- |
| 7800 | agents | `POST /agent/v1/report`, with a machine's token | the machines, through an HTTPS proxy |
| 7801 | admin | UI, JSON API, live updates | the browser, through an HTTPS proxy |
| 7802 | internal | `GET /status/<machine>.json`, `POST /decisions`, `GET /metrics`, `GET /healthz` | the same host or network only |

**Never publish 7802:** it has no login, because `runner-route` sends no credentials.

The image is distroless, runs as a non-root user, is built for amd64 and arm64, and keeps its
database in `/data`. Its `HEALTHCHECK` runs `switchyard healthcheck`.

### Config

```yaml
machines:
  laptop:
    labels: [self-hosted, laptop-box]
    token_env: LAPTOP_TOKEN
  desktop:
    labels: [self-hosted, desktop-box]
    token_file: /run/secrets/desktop-token
  router:
    labels: [self-hosted, router]
    role: router

github:
  - owner: your-org
    app_id: 123456
    private_key_file: /run/secrets/github-your-org.pem
  - owner: alice
    app_id: 234567
    private_key_file: /run/secrets/github-alice.pem

history_days: 30
```

| Field | Meaning |
| --- | --- |
| `machines.<name>` | Lowercase letters, digits, `-` and `_`. Also the name in the status URL and the metrics. `hosted` and `unknown` are taken. |
| `labels` | The labels workflows use in `runs-on`, with `self-hosted`. One of them must be the machine's own: two machines whose labels cover each other are an error. The machine's [groups](#what-a-machine-offers) are called by an own label, or by one with `-` and more, so no other machine's own label may begin like that (`desktop` and `desktop-box` are an error, routers included). |
| `token_env` / `token_file` | Where this machine's agent token is, never the token itself. At least 24 characters, one per machine: `openssl rand -hex 32`. |
| `role: router` | The machine that runs `runner-route`'s own short jobs. It has no agent, no token and no card, and its jobs are left out of the totals. |
| `github` | The accounts whose jobs are shown, see [below](#jobs-from-github). Without it Switchyard shows the machines only. |
| `github[].owner` | The organization or personal account. Only this account's installation of the App is read. |
| `github[].app_id` | The App's id. Two accounts may name the same App. |
| `github[].private_key_file` / `private_key_env` | Where the App's private key (PEM) is, never the key itself. |
| `history_days` | How long the history of machines and jobs is kept, and how far back the first read of the jobs goes. Default 30. |

The file is read at the start. A mistake stops the start, with every problem listed.

### Jobs from GitHub

Switchyard reads jobs through a GitHub App that can only read. Create one **on each account** whose
repos it should show: a private App can only be installed on the account that owns it, and a public
one could be installed by anybody.

1. Open the new App form:
   - organization: `https://github.com/organizations/<your-org>/settings/apps/new` (as an owner);
   - personal account: <https://github.com/settings/apps/new>.
2. Give it a name (unique on GitHub) and any homepage URL. Under **Webhook**, untick **Active**.
3. Under **Repository permissions**, set **Actions** to **Read-only**. **Metadata** becomes read-only
   by itself. Leave everything else at "No access".
4. Under **Where can this GitHub App be installed?**, choose **Only on this account**. Create it.
5. Note the **App ID**, and generate a **private key**: the browser downloads a `.pem` file. Move it
   to the server and delete the download.
6. Open **Install App** and install it on the account, for all or for selected repos. **The repos it
   is installed on are the repos Switchyard shows.** Later changes show up within 10 minutes.
7. Add the account to `github` in `switchyard.yaml`, make the key readable for the container's user
   (id 65532), and restart Switchyard.

The first read of the last 30 days runs in the background, the newest first, and takes minutes to
hours, depending on the number of runs. The page works meanwhile and says how far it is.

- **How fresh:** a repo with unfinished runs is read every 15 s, a quiet one every minute, and all of
  them at once when a machine's busy slots go up.
- **Cost:** GitHub allows an App at least 5,000 requests an hour per account, and does not count the
  ones that find nothing new. With 15 made-up repos an hour without jobs counted 12 requests, and an
  hour with 30 runs of 3 jobs 172. When little is left, Switchyard asks less often.
- **Which machine:** a job belongs to the one machine that has all of its labels, or whose own label and
  `-` a label begins with (`desktop-box-android` is the desktop's). If none or several have them, it is listed under "unknown machine". Correcting the labels in the config corrects the
  history too.
- A machine can be busier than the jobs on its card: it also runs jobs of repos the App is not
  installed on.
- Archived repos are not read. If a repo has more than 1,000 runs in one day, the history has only
  1,000 of them.

### Use

The **Use** page has the numbers of the last 1, 7 or 30 days, for each machine and each repo:

| Number | Meaning |
| --- | --- |
| Use | The busy part of the job slots while the machine was online, also with jobs of repos that are not watched |
| Jobs | Those that ended in the period, and how long they ran in all |
| Wait, Duration | Until a runner took the job, and from then to its end: the median, and the time from which on the slowest 5% begin |
| Failed | Failed and timed out jobs, of all but the cancelled and skipped ones |

- The jobs of the `role: router` machine are left out.
- Offline time does not lower the use. Time in which Switchyard did not run is not recorded, and
  counts neither as online nor as idle.
- The use begins with Switchyard's first start: only jobs can be read from before. The page says so
  while its history is younger than the period, or `history_days` shorter.
- Without `github` there is only the use of the machines.

### Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `SWITCHYARD_ADMIN_PASSWORD` / `_FILE` | (required) | Admin password, at least 12 characters |
| `SWITCHYARD_CONFIG` | `/config/switchyard.yaml` | The config file |
| `SWITCHYARD_DB` | `/data/switchyard.db` | SQLite database; losing it loses only history (jobs are read again), sessions, and what the machines that are off offer, until they report again |
| `SWITCHYARD_AGENTS_ADDR` | `:7800` | Agents listener |
| `SWITCHYARD_ADMIN_ADDR` | `:7801` | Admin listener |
| `SWITCHYARD_INTERNAL_ADDR` | `:7802` | Internal listener |
| `SWITCHYARD_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |
| `SWITCHYARD_DEMO` | `false` | Made-up machines and jobs; no config file, nothing kept |
| `SWITCHYARD_GITHUB_API` | `https://api.github.com` | GitHub's API; for tests. GitHub Enterprise Server is untested |
| `GOMEMLIMIT` | `40MiB` | Go's soft memory limit; set in the image |

Backup, while it runs: `docker exec switchyard switchyard backup - > copy.db`

## Agent

| Variable | Meaning |
| --- | --- |
| `SWITCHYARD_URL` | The server's agent address, e.g. `https://switchyard-agents.example.com` |
| `SWITCHYARD_AGENT_TOKEN` / `_FILE` | This machine's token. It also says which machine is reporting. |
| `SWITCHYARD_RUNSCALER_URL` | runscaler's health address, e.g. `http://127.0.0.1:8080/healthz` |
| `SWITCHYARD_GROUPS` | Optional: the file that says [what the machine offers](#what-a-machine-offers) |
| `SWITCHYARD_STATUS_FILE` | Optional: a file the agent also keeps the status in, as the [backup](#while-switchyard-is-down) for `runner-route` |

Download the binary for the machine from the
[release](https://github.com/telperiontech/telperion/releases?q=switchyard) and check it against
`switchyard-agent-SHA256SUMS`. With the settings in the environment, `switchyard-agent check` prints
what would be reported, and sends nothing:

```json
{"power":"ac","busy":3,"capacity":8,"version":"0.1.0"}
```

Then let the system start it:

| System | Example |
| --- | --- |
| Linux | [`switchyard-agent.service`](examples/agent/switchyard-agent.service) (systemd) |
| macOS | [`com.example.switchyard-agent.plist`](examples/agent/com.example.switchyard-agent.plist) (launchd) |
| Windows | [`windows-task.ps1`](examples/agent/windows-task.ps1) (scheduled task) |
| Linux, in a container | [`compose.yml`](examples/agent/compose.yml): the server's image holds the agent too |

On macOS and Windows use the binary: a container there runs in a VM and cannot see the machine's
power state. The macOS binaries are not signed; if one was downloaded with a browser, clear the
quarantine flag with `xattr -d com.apple.quarantine switchyard-agent-darwin-arm64`.

- If runscaler does not answer, the agent reports 0 of 0 slots, so nothing is routed to the machine.
- `power` is `ac`, `battery` or, if it cannot be read, `unknown`. A machine without a battery is on
  `ac`.
- If the server does not answer, the agent tries again after 1, 2, 4, 8 and then every 15 s.
- A machine is offline after 60 s without a report.

### What a machine offers

A **group** is a set of the machine's runners with one image and one label. Declare each group once,
on the machine, next to the autoscaler's config, where its image is chosen. `SWITCHYARD_GROUPS` names the file:

```yaml
groups:
  linux:
    label: desktop-box
    offers: [linux, amd64]
    scale_sets:
      desktop-box: alice/app
      desktop-box-your-org: your-org
  android:
    label: desktop-box-android
    offers: [linux, amd64, android]
    limit: 2
    scale_sets:
      desktop-box-android-your-org: your-org
```

| Field | Meaning |
| --- | --- |
| `groups.<name>` | Lowercase letters, digits, `.`, `_` and `-` |
| `label` | What jobs ask for, together with `self-hosted`: an own label of the machine in `switchyard.yaml`, or that label, `-` and more. The scale sets must have exactly these two labels. |
| `offers` | Plain names, compared exactly with a job's [`needs`](../../actions/runner-route/README.md#needs). There is no list of allowed names. |
| `scale_sets` | Each scale set of the group: its name in runscaler's config, and the organization or repository it is registered at. A group may serve fewer owners than its machine. |
| `limit` | Optional: jobs at a time over all its scale sets. runscaler does not report its `max-runners`, so it is repeated here. |

- The file is read at the start. A mistake stops the agent, with every problem listed;
  `switchyard-agent check` shows the result. [`groups.yaml`](examples/agent/groups.yaml) is an example.
- **A label that is not the machine's own is ignored:** a token must not be able to draw other machines' jobs to
  its machine. The server logs it, and the card says so. The rest of the report counts.
- **Two groups must not share a label.** GitHub may give a job to any scale set that has all of its
  labels, so a plain job could land on an Android runner. GitHub also does not change the labels of an
  existing scale set ([scaleset#140](https://github.com/actions/scaleset/issues/140)): a new group is a new scale set.
- If runscaler does not answer, the groups are still reported, with nothing ready. A scale set it does
  not know is not ready, and logged.
- The server remembers the last report, also over a restart. So a job that only a machine that is off can
  build waits for it, instead of failing.
- **A machine that is taken out of `switchyard.yaml` is forgotten:** its status is a `404`, and its last
  report is deleted at the next start.
- Without `SWITCHYARD_GROUPS` the agent reports what it did before, and the machine counts as Linux.

## runner-route

Point a target's `status` at the internal listener:

```json
"laptop": {
  "labels": ["self-hosted", "laptop-box"],
  "status": {
    "url": "http://127.0.0.1:7802/status/laptop.json",
    "max_age": 60,
    "accept": ".power == \"ac\"",
    "free": ".capacity - .busy"
  }
}
```

```json
{ "time": 1766150000, "power": "ac", "busy": 3, "capacity": 8,
  "groups": [{ "name": "linux", "labels": ["self-hosted", "laptop-box"], "offers": ["linux", "arm64"], "busy": 3,
               "serves": [{ "scope": "your-org", "ready": true }] }] }
```

`time` is when the server received the last report, so a machine's wrong clock does not matter.
[`groups`](../../actions/runner-route/README.md#groups-in-a-status) is only there when the agent declares them.

| Machine | Answer |
| --- | --- |
| reports | `200`, fresh |
| is off | `200` with the old `time`, and what it offered last |
| never reported, or is not in the config | `404` |

Last reports are written to the database once a minute and at shutdown, so after a crash a `time` can be
up to a minute too old, never too new.

### While Switchyard is down

`runner-route` then asks the target's
[`backup_urls`](../../actions/runner-route/README.md#backup-addresses). Without a backup that answers, no
machine counts as up. So name one, and run Switchyard and the route runner on the same host.

The agent can be the backup's source: with `SWITCHYARD_STATUS_FILE=/run/switchyard-agent/status.json` it
writes the same JSON there at every report, also when the server does not answer. Any web server on the
machine that the route runner can reach serves the file. Its `time` comes from the machine's clock. The file
is replaced by a rename; mount its **folder** into a container, not the file.

### Decisions

With `"report_url": "http://127.0.0.1:7802/decisions"` in its config, `runner-route` (1.4 and later) also posts what it decided.
The queue on the page then shows it below the reason Switchyard itself knows ("desktop is offline",
"All 2 android slots of desktop are busy"). Anybody who reaches the internal listener can post one, so it is
**display only**: no status, metric or match uses it. Switchyard takes 5 a second after a burst of 50, of at most
4 KB each, and keeps the last 500 in memory.

## Metrics

`GET /metrics` on the internal listener, in the Prometheus format:

| Metric | Labels | Meaning |
| --- | --- | --- |
| `switchyard_machine_online` | `machine` | 1 while it reports, 0 when it stopped |
| `switchyard_machine_busy` | `machine` | Busy job slots, while online |
| `switchyard_machine_capacity` | `machine` | Job slots, while online |
| `switchyard_jobs_queued` | `machine` | Jobs that wait for a runner |
| `switchyard_oldest_queued_seconds` | `machine` | How long the longest waiting job has waited; 0 when none waits |
| `switchyard_jobs_total` | `machine`, `conclusion` | Jobs that ended since the server's start, without `runner-route`'s own |
| `switchyard_github_last_success_seconds` | | Seconds since GitHub was last read, for the account where that is longest ago |
| `switchyard_build_info` | `version` | Always 1 |

For the first minute after a start, a machine that was not heard from yet has no
`switchyard_machine_online`, so a restart raises no alert.

The job metrics exist only with `github` in the config. Their `machine` can also be `hosted`
(GitHub-hosted) or `unknown`. No metric names a repo.

```yaml
groups:
  - name: switchyard
    rules:
      - alert: RunnerMachineGone
        expr: switchyard_machine_online == 0
        for: 10m
        annotations:
          summary: "{{ $labels.machine }} has stopped reporting to Switchyard"
      - alert: RunnerMachineWithoutSlots
        expr: switchyard_machine_capacity == 0
        for: 10m
        annotations:
          summary: "The autoscaler on {{ $labels.machine }} does not answer, or allows no jobs"
      - alert: RunnerJobWaitsTooLong
        expr: switchyard_oldest_queued_seconds > 1800
        for: 5m
        annotations:
          summary: "A job for {{ $labels.machine }} has waited for {{ $value | humanizeDuration }}"
      - alert: SwitchyardGitHubStale
        expr: switchyard_github_last_success_seconds > 900
        for: 5m
        annotations:
          summary: "Switchyard has not read GitHub for {{ $value | humanizeDuration }}; its jobs are old"
```

## Upgrading to 0.3

- **Labels:** the start fails if one machine's own label is the beginning of another's, up to a `-`:
  `desktop` and `desktop-box`, or `mac` and `mac-mini`. The error names both. Rename one of the two before
  you update, in `switchyard.yaml`, at the runners and in `runs-on`.
- **Back up the database first:** 0.2 does not open the database of 0.3. The way back is the copy from
  before the update.
- Server, agents and `runner-route` can be updated in any order. An agent of 0.2 reports no groups, and a
  server of 0.2 ignores them; `runner-route` 1.2 and 1.3 ignore them in the status.
- A machine that is off, or was not heard from since a restart, now answers with its last report and the old `time`
  instead of a `404`. `runner-route` treats both the same up to 1.3.

## Development

Everything builds and is tested in Docker. The UI alone runs on the host:

```sh
pnpm nx run switchyard:test        # UI build, go vet, go test, contract test
pnpm nx run switchyard:build       # the image
pnpm nx run switchyard:demo        # the image in demo mode, admin on http://localhost:10508
pnpm nx run switchyard-ui:serve    # UI dev server on http://localhost:10507, API from the demo
pnpm nx run switchyard:rss-check   # a minute with a busy month of history; fails above 64 MB
pnpm nx run switchyard:agents      # the agent for every system, in dist/agents
```

The contract test ([`test/contract`](test/contract)) runs the real `runner-route` action against the
server's status answers. It needs bash, curl and jq, and is skipped on Windows; the Docker target
always runs it, also with the released versions 1.2.0 and 1.3.0 of the action.

No test needs GitHub: [`githubtest`](internal/github/githubtest) is a made-up one, and
[`test/fakegithub`](test/fakegithub) serves it to a running server (`SWITCHYARD_GITHUB_API`).

The name appears to users in the UI's title and header, the environment variables, the metric names
and the image. Of the code only the Go module path, the commands and the Nx projects carry it.

**Release:** push a tag `switchyard-vX.Y.Z`. The
[workflow](../../.github/workflows/switchyard.publish.yml) publishes the image to ghcr.io and
attaches the agent binaries to the GitHub release.

## License

[Apache-2.0](LICENSE)
