# Step progress and logs

Part of the [Beacon design](../DESIGN.md).

## Problem

A running release step shows one line today: its state and a detail such as `built: pending`. To
see where a release stands and why it is slow or failed, one opens GitHub, npm and Coolify in turn.
The run page should show, per step, every stage it went through and the logs of each stage:

- the GitHub release (or tag) Beacon created,
- the GitHub Actions run: its jobs and steps live, and the full log of each job,
- the npm check: each look at the registry until the version is there,
- the Coolify deployment: its log, line by line while it runs.

Beacon stays a cockpit: it shows what the platforms report and keeps no copy of their logs.

## What the platforms offer

Verified on 2026-11-29 against live GitHub runs, the Coolify source (v4.7.10) and npmjs.org.

### GitHub Actions

- `GET /repos/{o}/{r}/actions/runs/{run}/jobs` lists the jobs of a run with their steps: name,
  status, conclusion, `started_at`, `completed_at`. It answers conditional requests (`304` costs no
  rate limit).
- `GET /repos/{o}/{r}/actions/jobs/{job}/logs` answers `302` to an Azure blob (signed URL, valid for
  a minute). The redirect counts against the rate limit; the blob download does not.
- **While a job runs, its log text is practically not available.** The blob of a running job is an
  `AppendBlob` that grows only in blocks of about 2 MB. A job with less output has no blob at all
  (`404`) until it ends; a large one lags behind by up to its last 2 MB (measured: 21 minutes behind
  on a nodejs/node test job). There is no public API for the line-by-line stream the GitHub UI shows.
- **When a job ends, its full log is there at once**: a `BlockBlob` whose creation time equals the
  job's `completed_at`. The blob honours `Range` (`206`, `416` past the end) and `If-None-Match`
  (`304`).
- Skipped jobs have no log.
- The `workflow_job` webhook event (queued, in progress, completed, with steps) is covered by the
  `Actions: read` permission Beacon already has.

### Coolify

- `GET /api/v1/deployments/{uuid}` returns the deployment with `logs`: a JSON string holding an
  array of `{command, output, type, timestamp, hidden, batch}`. Coolify appends each entry to the
  database as it is produced, so polling this endpoint gives the log almost live. There is no
  offset or tail parameter: each answer carries the whole log.
- Coolify redacts the application's secrets in the log before it stores it.
- **`logs` is left out of the answer, without an error, unless the token can read sensitive data**:
  the `read:sensitive` (or `root`) ability, and the token's user is a team admin or may
  `viewSensitive` the application.
- Deployment statuses: `queued`, `in_progress`, `finished`, `failed`, `cancelled-by-user`,
  `skipped`. Beacon's adapter does not map `skipped` yet (it stays pending until the stall timeout);
  this is fixed first.

### npm

- `GET /{name}/{version}` returns that version's manifest (about 30 KB for `@telperion/js-utils`)
  or `404` while it is missing. Cloudflare serves it uncached (`CF-Cache-Status: DYNAMIC`, also for
  the `404`).
- The packument the poller reads (448 KB for the same package) answers conditional requests with
  `304`, so an unchanged poll costs nothing. But it is `Cache-Control: public, max-age=300` and is
  served from the CDN (`CF-Cache-Status: HIT`, with an `Age`): **a version just published can stay
  out of it for up to 5 minutes.** (Checked 2026-11-30.)

## Design

### The stage timeline (built in phase 1)

A step's timeline is derived from two logs; only the first is new:

- **The step's own changes** (`step_events`). Every change of a step goes through
  `Store.SaveStep` (and its first form through `CreateRun`), whoever makes it: the trigger, the
  chain watcher, the deploy watcher, cancel, resume. `SaveStep` logs the step in the same
  transaction when its attempt, state, detail, URL or deployment id differs from its last logged
  form, the way `setState` logs stage transitions in `events`. Nothing else writes the table, so
  no code path can forget it. "Release created" is the step turning `running` with the release URL;
  a deploy's progress is its detail moving through Coolify's statuses.

  ```sql
  CREATE TABLE step_events (
  	id      INTEGER PRIMARY KEY,
  	run     INTEGER NOT NULL REFERENCES plan_runs(id) ON DELETE CASCADE,
  	step    TEXT NOT NULL,
  	at      INTEGER NOT NULL,
  	attempt INTEGER NOT NULL DEFAULT 0,
  	state   TEXT NOT NULL,
  	detail  TEXT NOT NULL DEFAULT '',
  	url     TEXT NOT NULL DEFAULT '',
  	ref     TEXT NOT NULL DEFAULT ''   -- the deployment the step started
  );
  ```

- **The stage transitions of the step's version** (the existing `events`, not copied). A release or
  re-run step sees its version's `tagged`, `built` and `published` transitions (and `deployed` when
  it waits for that); a deploy step sees `deployed` on its target since the run started; an
  `update-deps` step only itself.

`Store.Timeline` merges both per step, oldest first, the newest 200 of each. The UI reads every
step's timeline in one request, `GET /api/runs/{id}/timeline`, and reads it again when the run or
one of its packages changes (a stage can move without the step changing). Step events are pruned
with their run and by the age limit of `events`.

`model.Obs` has a `Ref` (the platform's id of what it observed; today the GitHub Actions run id),
stored in `stage_states` and `events`. The CI progress and log endpoints of the next phases need
it, and parsing ids out of URLs is not a contract.

Later phases add their own entries to the same timeline: job and step changes of the CI run, and
the npm checks (see below).

### Following the CI run

Built in phase 2. This is the live part of the CI stage: which job and which step runs, since when,
and how long the finished ones took.

- **What is asked.** `adapter.JobLister` (implemented by GitHub Actions; other CI simply has none)
  lists the jobs of a run with their steps: `Jobs(ctx, pkg, run)`, where `run` is the built
  stage's `Ref`. GitHub's `/actions/runs/{run}/jobs` is asked conditionally, so an unchanged answer
  is a free `304`. It reads, so it works without the App on public repos, like the CI observations.
- **When.** The runner asks while a release or re-run step is running and its version's built stage
  has a run: every `StatusEvery` (15 s) while the run is in progress, at once when the run has
  finished (so the final job states are kept even when the step fails or ends in the same pass),
  and no more once the recorded jobs of that run have all finished. A `workflow_job` webhook
  delivery wakes the repo's CI polls and asks the runner to read the jobs it follows now
  (`Runner.KickJobs`), instead of after up to 15 s. A failed request is logged and asked again
  later: the jobs only inform, the step is decided by the chain.
- **What is kept.** `ci_jobs` holds each job as last reported (status, conclusion, start and end
  times, steps as JSON), one row per job id; a re-run's jobs get new ids, so earlier attempts stay.
  A row is written only when the job changed, and a change publishes a notice for the run, so the
  run page reads it again. Rows unchanged for longer than the events' age limit are pruned.
- **On the timeline.** A job's start and end are derived from the CI's own `started_at` and
  `completed_at`, not from when Beacon saw them, as `job` entries. The step's history also carries
  the version's jobs; the run page shows them above the timeline, each folding out to its steps
  with state and duration (running and failed jobs open).

Phase 3 adds the log reader next to it:

```go
// adapter.LogReader: a finished job's log as a stream, from offset (Range).
JobLog(ctx context.Context, pkg catalog.Package, job string, from int64) (io.ReadCloser, error)
```

### Logs (not stored, streamed from the source)

Log text never enters SQLite. GitHub keeps job logs for 90 days by default and Coolify keeps a
deployment's log as long as the deployment; Beacon reads them when someone looks.

Built in phase 3.

- **CI job log:** `GET /api/runs/{id}/steps/{key}/logs/jobs/{job}` (`adapter.LogReader`).
  - Beacon asks GitHub for the log **without following the redirect** and fetches the signed blob
    URL from `Location` itself, without the token. The token never depends on the HTTP client
    dropping it for another host, and only that one request counts against the rate limit.
  - `?tail=N` (at most 4 MB) answers JSON `{start, size, text}`, cut to start at a line. The blob
    ignores suffix ranges (`bytes=-N`), so Beacon asks it for one byte (`bytes=0-0`) to learn the
    size, then for `bytes=<size-N>-`. The UI loads the last 1 MB this way.
  - Without `tail`, the endpoint copies the whole log to the response as text, without keeping
    it; `?download=1` makes it a file. The UI offers this as "Download the full log".
  - A job that has not finished (no blob yet) or whose log has expired answers 404 with a reason.
    The UI offers the log only for finished jobs.
- **Coolify deployment log:** `GET /api/runs/{id}/steps/{key}/logs/deploy` is a server-sent event
  stream (`adapter.DeployLogReader`).
  - While the connection is open, Beacon reads the deployment every 3 s and sends the entries
    added since its last message: `{"type": "entries", "from": n, "entries": [...]}`. When the
    deployment has ended it sends `{"type": "end", "status": ...}` and closes.
  - A failed read sends a `problem` message and goes on. A log Beacon cannot read sends `error`
    and ends the stream: no `logs` field (the token needs `read:sensitive`), a deployment Beacon
    adopted and did not start, or a log over 16 MB (Coolify sends the whole log every time, and
    Beacon decodes it in memory).
  - Each connection starts from the first entry. `@telperion/ng-pack`'s `SseClient` reconnects
    with a new `EventSource`, so `Last-Event-ID` would not reach the server. The UI's
    accumulation restarts with the connection, so a reconnect costs a resend, not a gap.
  - Entries with `hidden: true` (Coolify's debug commands) are sent with the flag; the UI hides
    them behind a checkbox. stderr entries are marked.
- **Only Beacon's own references are fetched.** The job must be one Beacon recorded for the
  step's version (`ci_jobs`), and the deployment is the one the step started (`deployId`). Ids in
  the request alone are never used, so the log endpoints cannot be pointed at other URLs or repos
  (no SSRF, no reading a repo the step did not touch).
- **Log view.** GitHub logs are shown with their timestamps, `##[group]` blocks folded (open when
  they hold an `##[error]`), errors, warnings and `[command]` lines marked, and ANSI colours kept.
  Both logs scroll in a box that opens at its end and stays there as lines arrive
  (`flex-direction: column-reverse`, no script). A log is loaded only when its section is opened.
- Logs are shown on the admin listener only, like everything else. GitHub masks registered secrets
  and Coolify redacts application secrets before they store the log; Beacon adds no masking of its
  own and says so in the docs.

### The npm check

Built in phase 4. The gain is freshness, not bandwidth: the step sees its version as soon as npm
has it, not up to 5 minutes later when the packument's CDN copy expires.

- **What is asked.** `adapter.VersionChecker` (`HasVersion`) asks the registry about one version.
  npm implements it with `/{name}/{version}`: `200` is published, `404` is not yet. It is for
  registries whose single-version answer is fresher than their version list. OCI does not have one:
  no lag of its tag list was measured.
- **When.** The runner checks while a release or re-run step waits for `published` (the stage is
  in its chain up to `until`) and the stage before it (the build) is ok, every `StatusEvery`
  (15 s), until the version is there.
- **What it does.** A found version is observed as published, as if the poller had seen it, so
  the step goes on at once. The overview keeps polling the packument for the list of versions.
- **What is kept.** `artifact_checks` sums the checks of a version in one row: the first and last
  check, how many, when it was found, and the last problem. A row update per check, no row per
  check. The timeline derives from it: "not on the registry yet" at the first miss, "still not
  there after N checks" (or "the registry did not answer: …") at the latest, and "on the registry,
  after N checks" when found.

### UI

As built: each step on the run page folds out a "History": a release's CI jobs (each with its
steps, durations and, once finished, its log) above the timeline of the step's own changes, its
version's stages, its jobs and its registry checks. A deploy step that started a deployment also
folds out its live "Deployment log". Logs are loaded only when their section is opened.

The log view renders ANSI colours and GitHub's `##[group]` / `##[endgroup]` blocks as foldable
groups and marks `##[error]` and `##[warning]` lines. It renders every line of the loaded part (at
most 1 MB of a job's log); virtual scrolling is left until a log shows it is needed.

Not built: a strip of the step's stages (tagged → built → published → deployed) above the history;
the overview's stage pipeline shows them today. The log view and that strip are generic and fit
`@telperion/ng-ui` (or a custom element in `@telperion/elements`); the stage strip is the component
DESIGN.md already lists for `ng-ui`. Where they live is the owner's call.

## Permissions

- **GitHub App: no new permission.** Jobs, steps and logs need `Actions: read`, which the read
  token already has. Subscribing the App to the `workflow_job` event is optional (it makes job
  changes arrive without waiting for the next poll). It adds no permission, so installations are
  not expected to approve it again; to confirm when the App is changed.
- **Coolify: the token needs `read:sensitive`** in addition to what deploying needs, and its user
  must be a team admin or allowed to view the application's sensitive data. Without it everything
  works except the deploy log.

## Resources

| What | Cost |
| --- | --- |
| SQLite | a few dozen `step_events` rows per step |
| Memory, CI log | a 32 KB buffer per open log view; nothing kept |
| Memory, Coolify log | one decoded log per poll per watched deployment; the body is read with a 16 MB limit, past which the stream points to Coolify |
| GitHub API | one conditional jobs request per 15 s per running build (mostly `304`, free), one redirect request per opened job log |
| Coolify API | one request per 3 s per watched deployment, only while someone watches |
| npm | one uncached request per 15 s while a release waits for its version after the build (a `404` is a few bytes; the found version about 30 KB, once) |

Nothing polls faster than today when nobody has a log open, except the jobs list of a running build
and the version check of a release waiting to be published.

## Phases

1. **Prerequisites (built):** map Coolify's `skipped` status (as failed); `Ref` on observations;
   the `step_events` table, written by `SaveStep`; `GET /api/runs/{id}/timeline`; the run page
   shows each step's history.
2. **CI progress (built):** `JobLister` for GitHub Actions, the `ci_jobs` table, the runner
   following a release's run, `workflow_job` hints and `Runner.KickJobs`, job entries on the
   timeline, the CI jobs list on the run page.
3. **Logs (built):** `LogReader` and the job log endpoint (tail and download); the Coolify log
   stream; the log views in the UI.
4. **npm check (built):** `VersionChecker` for npm, the `artifact_checks` table, the runner
   checking a release's version after its build, check entries on the timeline.

## Open questions

- Whether a job's log is still served after a re-run of that job (a new job id is expected; the
  timeline keeps both attempts).
- The size of Coolify deployment logs in practice for image deployments (expected small; the 16 MB
  limit is a guard, not a measurement).
- Whether an OCI registry's tag list lags behind a push the way npm's packument does; if one does,
  its adapter gets a `VersionChecker` (a manifest `HEAD`).
