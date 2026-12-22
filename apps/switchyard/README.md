# Switchyard

A small self-hosted panel for people who run GitHub Actions jobs on a few machines of their own. It
shows which machine is up, how full it is and what it runs on, live. It also serves the machine
status that [`runner-route`](../../actions/runner-route) routes jobs by. See the
[design](DESIGN.md) and the [roadmap](ROADMAP.md).

**Status: phase 1 (machines).** Jobs from GitHub (what runs where, what waits) are the next phase.

There are two programs, released together under one tag:

- **`switchyard`**, the server: one Go binary with the UI inside, and a SQLite file. It idles at
  about 12 MB of memory.
- **`switchyard-agent`**, on each machine: reads the busy job slots from
  [runscaler](https://github.com/ysya/runscaler) and the power state from the operating system, and
  reports them every 15 s. It connects out, so the machine needs no open port.

## Try it

Demo mode has made-up machines and needs no config:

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
| 7802 | internal | `/status/<machine>.json`, `/metrics`, `/healthz` | the same host or network only |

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

history_days: 30
```

| Field | Meaning |
| --- | --- |
| `machines.<name>` | Lowercase letters, digits, `-` and `_`. Also the name in the status URL and the metrics. |
| `labels` | The labels workflows use in `runs-on`. One of them must be the machine's own: two machines whose labels cover each other are an error. |
| `token_env` / `token_file` | Where this machine's agent token is, never the token itself. At least 24 characters, one per machine: `openssl rand -hex 32`. |
| `role: router` | The machine that runs `runner-route`'s own short jobs. It has no agent and no token, and is not shown yet. |
| `history_days` | How long the machines' history is kept. Default 30. |

The file is read at the start. A mistake stops the start, with every problem listed.

### Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `SWITCHYARD_ADMIN_PASSWORD` / `_FILE` | (required) | Admin password, at least 12 characters |
| `SWITCHYARD_CONFIG` | `/config/switchyard.yaml` | The config file |
| `SWITCHYARD_DB` | `/data/switchyard.db` | SQLite database; losing it loses only history and sessions |
| `SWITCHYARD_AGENTS_ADDR` | `:7800` | Agents listener |
| `SWITCHYARD_ADMIN_ADDR` | `:7801` | Admin listener |
| `SWITCHYARD_INTERNAL_ADDR` | `:7802` | Internal listener |
| `SWITCHYARD_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |
| `SWITCHYARD_DEMO` | `false` | Made-up machines; no config file, nothing kept |
| `GOMEMLIMIT` | `40MiB` | Go's soft memory limit; set in the image |

Backup, while it runs: `docker exec switchyard switchyard backup - > copy.db`

## Agent

| Variable | Meaning |
| --- | --- |
| `SWITCHYARD_URL` | The server's agent address, e.g. `https://switchyard-agents.example.com` |
| `SWITCHYARD_AGENT_TOKEN` / `_FILE` | This machine's token. It also says which machine is reporting. |
| `SWITCHYARD_RUNSCALER_URL` | runscaler's health address, e.g. `http://127.0.0.1:8080/healthz` |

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
{ "time": 1766150000, "power": "ac", "busy": 3, "capacity": 8 }
```

`time` is when the server received the last report, so a machine's wrong clock does not matter. A
machine that has not reported since the server started gets a `404`; after a restart the status is
complete again within about 15 s. While Switchyard is down, `runner-route` uses its fallback, so run
the two on the same host.

## Metrics

`GET /metrics` on the internal listener, in the Prometheus format:

| Metric | Labels | Meaning |
| --- | --- | --- |
| `switchyard_machine_online` | `machine` | 1 while it reports, 0 when it stopped |
| `switchyard_machine_busy` | `machine` | Busy job slots, while online |
| `switchyard_machine_capacity` | `machine` | Job slots, while online |
| `switchyard_build_info` | `version` | Always 1 |

For the first minute after a start, a machine that was not heard from yet has no
`switchyard_machine_online`, so a restart raises no alert.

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
```

## Development

Everything builds and is tested in Docker. The UI alone runs on the host:

```sh
pnpm nx run switchyard:test        # UI build, go vet, go test, contract test
pnpm nx run switchyard:build       # the image
pnpm nx run switchyard:demo        # the image in demo mode, admin on http://localhost:10508
pnpm nx run switchyard-ui:serve    # UI dev server on http://localhost:10507, API from the demo
pnpm nx run switchyard:rss-check   # a minute of reports; fails above 64 MB
pnpm nx run switchyard:agents      # the agent for every system, in dist/agents
```

The contract test ([`test/contract`](test/contract)) runs the real `runner-route` action against the
server's status answers. It needs bash, curl and jq, and is skipped on Windows; the Docker target
always runs it.

The name appears to users in the UI's title and header, the environment variables, the metric names
and the image. Of the code only the Go module path, the commands and the Nx projects carry it.

**Release:** push a tag `switchyard-vX.Y.Z`. The
[workflow](../../.github/workflows/switchyard.publish.yml) publishes the image to ghcr.io and
attaches the agent binaries to the GitHub release.

## License

[Apache-2.0](LICENSE)
