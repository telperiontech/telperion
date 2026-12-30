## One rule per action

Somebody presses a button twice, types while a search is going on, or asks for a report that is being built. What the second start does is a decision, and `strategy` is where an action states it:

| `strategy` | A call during a run | For |
| --- | --- | --- |
| `exhaust` (default) | is ignored | a button, a periodic job |
| `switch` | cancels the run and takes its place | a search, reading again |
| `concat` | waits for its turn | changes that must arrive in order |
| `merge` | runs next to the others | rows that are independent |
| `join` | shares the run and its answer | a token renewal, an expensive report |
| `trailing` | waits; only the newest waiting call is kept | saving while someone types |

A call that arrives while nothing runs always starts at once, whatever the strategy.

## Try it

Each press calls six actions that do the same work, 1.5 seconds long, and differ only in their `strategy`. Press three or four times quickly.

<!-- demo: strategies -->

What to look for:

- **exhaust** runs the first press. The others never run.
- **switch** stops a run as soon as the next press arrives, so only the last one finishes.
- **concat** runs every press, one after the other.
- **merge** runs every press at the same time.
- **join** runs once, and every press gets the answer of that run.
- **trailing** runs the first press, then the last one. Those in between never run.

“Cancel” calls `cancel()` on all six: it stops the runs going on and drops the waiting calls. The actions can run again.

## One rule per key: by

With `by` the rule works per key, e.g. one save per document. Runs with different keys do not affect each other, and nothing is kept for a key once its runs ended.

```ts
import { action } from '@telperion/app-kit/action';

const save = action((doc: Doc, { signal }) => api.put(`/docs/${doc.id}`, doc, { signal }), {
  strategy: 'trailing',
  by: doc => doc.id,
});
```

Keys are compared as the keys of a `Map`: use a string or a number, not a new object per call.

## Sharing a run

`join` answers every caller with the run that is going on, whatever input they passed. Use it with `by` when the input matters:

```ts
const report = action((month: string, { signal }) => buildReport(month, signal), {
  strategy: 'join',
  by: month => month,
});

const [mine, yours] = await Promise.all([report.call('2026-01'), report.call('2026-01')]); // built once
```

It is not a cache: a call after the run ended starts a new one.

## A replaced run stops its work

The work gets an `AbortSignal` next to its input. It is aborted when the run is cancelled or replaced during its work, so pass it on:

```ts
const search = action((text: string, { signal }) => fetch(`/api/search?q=${encodeURIComponent(text)}`, { signal }).then(response => response.json()), {
  strategy: 'switch',
});
```

Work that returns an Observable is unsubscribed as well. A Promise that does not listen to the signal goes on in the background, and its outcome is dropped.

## What a dropped call hears

`run(input)` returns nothing, so a dropped start is silent. `call(input)` returns a Promise, which rejects with `ActionDropped` when the call was ignored, replaced or cancelled. That is not a failure of the work, so it never appears in the state's `error`:

```ts
import { ActionDropped } from '@telperion/app-kit/action';

const found = await search.call(text).catch(error => {
  if (error instanceof ActionDropped) return null; // a newer search took its place
  throw error;
});
```
