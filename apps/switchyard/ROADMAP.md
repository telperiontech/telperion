# Switchyard roadmap

Phases for the [Switchyard design](DESIGN.md). Each one ends with a tagged image that runs in a real
setup before the next begins. Phases 0-2 are the first useful product.

## Phase 0: groundwork

- `libs/go-kit/githubapp`, moved out of Beacon; Beacon switches to it with its tests unchanged. Only
  phase 2 needs it, so it can be built alongside phase 1.
- App skeleton: `go.mod`, `serve` and `healthcheck`, Dockerfile, Nx project, publish workflow,
  licence (Apache-2.0, as frp-gate and Beacon), dev ports.
- **Check:** an App with only Actions and Metadata read, installed on an organization and on a
  personal account, can list runs and jobs of private repos in both.

## Phase 1 (0.1): machines

Released as 0.1.0, together with phase 2.

- `switchyard-agent` with runscaler and power; binaries for macOS, Linux and Windows.
- YAML config, reports, `machine_states`, `/status/<machine>.json`, `/metrics`.
- UI: login and the machine cards, live.
- Demo mode with made-up machines, also used for UI work and screenshots.
- Contract test: the real `runner-route` against the status answers.

Value: which machine is up, and how full it is.

## Phase 2 (0.2): jobs

Released as 0.1.0, together with phase 1.

- Collector, first read of 30 days, label matching.
- UI: running jobs on the cards, the queue, history. Demo mode gets made-up jobs.
- Job metrics and example alert rules.
- **Measured** with 15 made-up repos: at most 25 MB RSS while the first 30 days are read, 20 MB at
  the end. An hour without jobs makes 1,272 requests, 12 of which count against the limit; an hour
  with 30 runs of 3 jobs makes 2,032, of which 172 count.
- **Still to check,** with the real App on an organization and on a personal account: private repos
  can be read, unchanged answers stay `304` after the hourly token changes, and a waiting job shows
  up in the queue with the right age.

Value: what runs where, what waits.

## Phase 3 (0.2): use, and the switch of runner-route

Released as 0.2.0; `runner-route` 1.3.0 reads its status from Switchyard, with the old addresses as
`backup_urls`.

- The use page. **Measured** with a history of 50,000 jobs and 86,000
  machine states: 30 days take 0.2 s, and the server stays below 28 MB RSS while they are asked for
  every 2 s.
- `runner-route` reads its status from Switchyard. The old status endpoints stay for two weeks as
  the way back: only `status.url` changes.
- **Check:** stop Switchyard, start a job, and see that the fallback is what the design says.

Value: how well the machines are used, and one status path less to maintain.

## Phase 4 (0.3, with runner-route 1.4): platforms

**Built,** not released: [Switchyard](DESIGN.md#platforms-03),
[runner-route](../../actions/runner-route/README.md#the-decision).

- Agent: the groups file, groups in the report, and the status file as the backup address.
- Server: label rule, groups in the status, the last report kept over a restart, `POST /decisions`.
- `runner-route`: `needs`, groups, hosted targets with offers and a price, the new order of choice.
- UI: offers on the machine card, and why a job waits.
- **Check:** every row of the decision table as a unit test; the contract test with the real action,
  and with 1.2.0 and 1.3.0 against the new status; an old agent with the new server and the other way
  round; the memory check. **Measured** with 8 groups on each of two machines and a full history: at most 28 MB RSS.
- **Still to check,** live: a job queued for a machine that is off starts when it is back.
- **Order of the move:** agents, server and `runner-route` in any order. The config's new keys can go in first.
  Back to 0.2 needs a copy of the database from before the update, as with every new schema.

Value: a job lands on a machine that can build it, or waits for one.

## Later, if wanted

- Webhooks that wake a poll.
- More capacity sources; fixed runners.
