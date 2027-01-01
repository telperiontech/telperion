# Beacon deliveries: waiting on reviews and approvals

Part of the [Beacon design](../DESIGN.md). Agreed design for Beacon 2.0; nothing of it is built yet
(phases: [ROADMAP.md](../ROADMAP.md#phase-6-20-deliveries-and-stores)). The stores themselves (adapters,
config, uploads, what each API can do) are in [stores.md](stores.md).

## Problem

Beacon assumes that what a step starts ends within minutes, by itself. Three things do not:

- **A store review** (Chrome Web Store, App Store, ...) takes hours to weeks and can end in a rejection.
- **npm staged publishing**: CI stages the version, and it is public only after a maintainer approves it
  with 2FA. Beacon does not know the stage: the release step fails with "no progress" after
  `StallTimeout` (2 h) when nobody approves in time.
- **A pull request** of an `update-deps` step waits for its merge. This one works today, as a special
  case (`paused`).

They are the same thing: a version was handed over, and someone else decides when it is out. And plans
need that moment: "deploy the API once the extension that uses it is live".

What breaks when today's deploy step is pointed at a store:

1. Every status check that answers `pending` counts as progress, so the step never stalls, but it holds
   the package lock and its target's slot for the whole review.
2. A package with a pending stage is polled every 15 s (the hot tier), for days.
3. `Deploy` runs inside the runner's only goroutine: a long upload stops every plan. The HTTP client also
   has a 30 s timeout per request and cuts a response body at 64 MB.
4. Only finished runs are reported; a rejection seen after the run is silent.
5. Four states cannot say "approved, waiting for you to release it" or "live for 10 %".
6. "Can this be deployed?" is asked as "is it Coolify?" in `catalog`, `plan`, `bind`, `observe` and `api`.

## Decisions

- **One lifecycle for everything that is handed over**: a registry version, a deployment, a store
  submission, a pull request.
- **A store is a deployment target**, not a new stage. Each channel is its own target
  (`play-internal`, `play-production`); promoting a version is a deploy of it to the next target.
- **`published` and `deployed` stay two stages.** They share the lifecycle but not the rule about other
  versions: a registry keeps many versions side by side, a target replaces one with the next.
- **A deploy step is done when the version is live**, not when it was submitted: "a step is done when the
  chain says so, not when it was triggered" ([plans.md](plans.md#rules)). Other steps may start earlier,
  at a phase they name.
- **Waiting holds nothing**: no lock, no slot, no fast polling.
- **Still no conditions.** A rejection fails the step and its dependents are skipped. There is no "if
  rejected, do this".

## The lifecycle

A **delivery** is one version of a package on its way to one place (its registry, or a target).

| Phase | Meaning | Stage state |
| --- | --- | --- |
| `submitted` | Handed over; the place has it | `pending` |
| `in-review` | The place says it is being reviewed | `pending` |
| `approved` | It may go out, and has not | `pending` |
| `rolling-out` | Out for a part of the users (`rollout`: percent) | `pending` |
| `live` | Out for everyone | `ok` |
| `rejected` | The place refused it | `failed` |
| `failed` | It broke (an invalid package, a failed deployment) | `failed` |
| `withdrawn` | Taken back before it was live | `missing` |
| `replaced` | A newer version took its place before it was live | `missing` |

The state is derived from the phase by one pure function in `model`, so chains, cells, gaps and CDEvents
keep their four states.

Next to the phase, a delivery says **who it waits on**: `platform`, `you`, or nobody. This is separate from
the phase, since the same phase can wait on either:

| Delivery | Path |
| --- | --- |
| npm, staged | `submitted` (you: approve with 2FA) → `live` |
| npm, direct; OCI | `live` |
| Chrome Web Store | `submitted` → `in-review` (platform) → `live` |
| Edge Add-ons | `submitted` (platform; the API reports no review) → `live` |
| App Store, manual release | `submitted` → `in-review` (platform) → `approved` (you) → `rolling-out` → `live` |
| Pull request | `submitted` (you: merge) → `live` (merged) |
| Coolify | `submitted` (nobody: it is at work) → `live` |

Phases may be skipped. Order is what counts: `submitted` < `in-review` < `approved` < `rolling-out` <
`live`. An older version stays `live` on its target until the new one is, so a target shows both.

### Gaps

- `pending` that waits on the platform is progress, as today. It becomes a stuck gap when it lasts longer
  than the place's usual review time (`review-time`, a default per store).
- `pending` that waits on you is a gap at once, shown under "Your turn".
- `rejected` and `failed` are stuck gaps.

## In plans

### Depending on a phase

An entry of `needs` is a step, or a step with the phase to wait for. Without a phase it means done, as
today.

```yaml
recipes:
  - name: extension
    steps:
      ext:        { release: my-extension, bump: minor }
      ext-chrome: { deploy: my-extension, target: chrome, needs: [ext] }
      ext-edge:   { deploy: my-extension, target: edge, needs: [{ ext-chrome: submitted }] }
      api:        { deploy: my-api, target: production, needs: [ext-chrome] }   # once it is live
```

- The phase is `submitted`, `approved` or `live`. It is met when the step reached it or a later one.
- It may name a `deploy` step, a `release` step that waits until `published`, or an `update-deps` step
  `via: pr`.
- Naming a phase that the place never reports (`approved` on Edge) is a validation error. Each adapter
  declares the phases it reports.
- A dependent that started at `submitted` goes on when the step is rejected later; the run still ends
  `failed`.
- A plan that needs a version someone else submitted uses a normal `deploy` step: it adopts the running
  delivery and waits for it.

### Steps and runs that wait

- **`paused`** becomes the step state for every wait on a review or an approval, not only a pull request.
  The step carries the phase and who it waits on. It has no stall timeout. A delivery that waits on nobody
  (a Coolify deployment) keeps its step `running`, with its lock, its slot and the stall timeout.
- **A run is `waiting`** (new) when at least one step is paused and none is acting. It is active, not
  finished: it can be cancelled, and it goes back to `running` when a step moves.
- **Locks.** A step that pauses releases its package lock and its target slot. Other runs can release and
  deploy the package meanwhile.
- **Cancelling** a run stops watching. It does not withdraw a submission; that is its own action.

### A newer version during a review

Nothing is replaced silently. The preview shows the delivery in the way and, where the store can, offers
to replace it. That is its own tick, like a major version, and its own flag for API callers.

| The store | The preview |
| --- | --- |
| can replace or withdraw | needs the tick: "1.5.0 is in review. 1.6.0 takes its place and the review starts again." |
| cannot (Edge) | an error for that step: wait for the review to end |

It also names the runs that wait for the version being replaced. Their step **fails** with "replaced by
1.6.0" and its dependents are skipped: the plan was confirmed for 1.5.0, and 1.6.0 needs its own. This
rule is for targets. On a registry a staged 1.5.0 and a published 1.6.0 exist side by side.

One store's rejection does not touch the others: the submission to Edge goes on when Chrome rejects.

### Versions in long plans

A release's version is computed when the run starts. In a plan that waits for days, someone else may
release that version first. Today the step then finds the tag, adopts it, and follows a release that is not
its own. From 2.0 a step adopts an existing tag only when the preview said so, or when an earlier attempt
of the same step created it. Otherwise it fails: "1.5.0 was released outside this run; preview again". It
never picks another number by itself, since the confirmed plan named this one.

## Observing

- Waiting deliveries get their own polling tier: every 15 min when they wait on the platform, every 2 min
  when they wait on you. It applies to the job that watches the place, so the package's CI and registry
  jobs go cold meanwhile. Hot polling stays for deliveries that take minutes (Coolify, a build).
- A webhook, where a store has one (App Store Connect), only wakes the poll, like GitHub's.
- **What a place cannot report, Beacon remembers.** The submitting step records the `submitted`
  observation itself. An adapter that later sees only the live version leaves it alone until that version
  is live.
- The running version is the base of everything else, so an adapter must report at least that.

## Notifications

`notify` learns events of deliveries next to run outcomes:

| Event | When |
| --- | --- |
| `your-turn` | a delivery starts to wait on you |
| `rejected` | a place refused a version |
| `overdue` | a review takes longer than `review-time` |
| `key-expiring` | a target's key expires within 14 days ([stores.md](stores.md#credentials)) |

They are sent for deliveries outside of runs too. The store stays the outbox: an event is marked reported
once every receiver has it. They are on by default, next to `done`, `failed` and `cancelled`; an explicit
`on` list stays as written.

## UI

- **Overview**: a "Your turn" list on top, with what to do: a link to npm (approving needs 2FA there), or a
  button where Beacon can do it ("Release"). A package card shows `deployed 1/3` and what it waits for.
- **Package page**: one row per target with the live version and the one on its way, its phase and age,
  and "Withdraw" where the store can.
- **Run page**: the plan graph shows the phase in each node, and the run shows `waiting` with what it waits
  for.
- A place that reports no review says so ("Edge reports no review status") instead of showing a guess.

## Data

`stage_states`, `events` and `step_events` get `phase`, `waits_on` and `rollout`, used by the `published` and
`deployed` stages. The migration fills their phase from the state (`ok` → `live`, `pending` → `submitted`, `failed` → `failed`). Events get a reported
mark for the notifications. Like every migration it is one way: take a `beacon backup` first.

## Why it is a major version

- **Callers read "not `running`" as finished.** The released CLI does, and so may scripts that use the API:
  against 2.0 they stop early at a `waiting` run. (`?wait` and the MCP `run` tool change with the server.)
- A run can last for days, and a deploy step is done later than before on targets with a review.
- The tag of someone else's release is no longer adopted.
- Receivers get alerts they did not get before.

The config file stays compatible: every key is an addition, and a plain `needs` list keeps its meaning.

## Refactor first

Before any store, with no change in behaviour for Coolify:

1. Phase and "waits on" in `model`; state, gaps and cells derived from them.
2. Deploy targets by capability: the questions in `catalog`, `plan`, `bind`, `observe` and `api` go to the
   target's kind, not to `Coolify != nil`.
3. One adapter shape for all places ([stores.md](stores.md#adapter-interfaces)).
4. Slow writes outside the runner's goroutine: a worker does the transfer and hands the result back as an
   operation, like cancel and resume today.
5. `paused`, lock release, `waiting` runs and the polling tier, tried with the pull request step.
