# @telperion/app-kit/action

An action is work that can be started from several places, has one rule for overlapping starts, and whose state anyone can follow.

A button that must not send twice, a search where only the last text counts, a report several people ask for at once, a cleanup every minute: each needs an "is it running" flag, a decision about the second start, a place for the error and a way to cancel. `action` is those four things. It knows no framework: it runs in the browser and on a server, built on [RxJS](https://rxjs.dev).

```bash
npm install @telperion/app-kit rxjs
```

```ts
import { action } from '@telperion/app-kit/action';

const remove = action((id: string, { signal }) => api.delete(`/members/${id}`, { signal }), {
  after: () => members.reload(),
});

remove.run('42');
remove.run('42'); // ignored: the first one is still running

remove.state.subscribe(({ pending, inputs, error }) => render({ pending, inputs, error }));
```

## The work

`action(work, options?)` calls `work(input, { signal })` for each run. It returns a Promise or an Observable, whose last value is the result. A rejection, an Observable error or a synchronous throw fails the run.

`signal` is aborted when the run is cancelled or replaced during its work; an Observable is unsubscribed as well. It is not aborted once the work ended, so a returned `Response` can still be read.

An action has no retry, timeout or cache of its own. Put them in the work: `AbortSignal.any([signal, AbortSignal.timeout(5000)])`, RxJS `retry`.

## Overlapping starts: `strategy` and `by`

| `strategy` | A call during a run | For |
| --- | --- | --- |
| `exhaust` (default) | is ignored | a button, a periodic job |
| `switch` | cancels the run and takes its place | a search, reading again |
| `concat` | waits for its turn | changes that must arrive in order |
| `merge` | runs next to the others | rows that are independent |
| `join` | shares the run and its answer | a token renewal, an expensive report |
| `trailing` | waits; only the newest waiting call is kept | saving while someone types |

With `by` the rule works per key, e.g. one save per document. Runs with different keys do not affect each other, and nothing is kept for a key once its runs ended.

```ts
const report = action((month: string, { signal }) => buildReport(month, signal), {
  strategy: 'join',
  by: month => month,
});

const [mine, yours] = await Promise.all([report.call('2026-01'), report.call('2026-01')]); // built once
```

`join` answers every caller with the run that is going on, whatever input they passed. Use it with `by` when the input matters.

## Starting: `run`, `call` and `runs`

- **`run(input)`** returns nothing. The outcome is in the state, and a failure never becomes an unhandled rejection.
- **`call(input)`** returns a Promise. It resolves once the run settled, rejects with the error of the work, and rejects with `ActionDropped` when the call was ignored, replaced or cancelled, or came after `dispose()`.
- **`runs`** is an Observable of inputs that start runs by themselves.

All methods can be passed around detached: `button.addEventListener('click', () => save.run())`, `ids.forEach(remove.run)`.

```ts
import { ActionDropped } from '@telperion/app-kit/action';

const found = await search.call(text).catch(error => {
  if (error instanceof ActionDropped) return null; // a newer search took its place
  throw error;
});
```

## After a success: `after`

`after(value, input)` is awaited before the run settles, so nobody sees the old list next to a finished action. A Promise is awaited until it resolves, an Observable until it completes.

- **It cannot fail the run.** Its error is not reported either; handle it inside.
- **`cancel()` and `dispose()` let it finish.** The work is done and can't be taken back, so the run settles as usual. This matters when the reload removes the component that owns the action.
- **A run that replaces this one (`switch`) does stop it.**

## Following it

`state` emits the current state on subscribe and then every change. There is one state per action, also with `by`.

| `state` | |
| --- | --- |
| `pending` | whether a run is going on |
| `inputs` | the inputs of the runs going on, e.g. to show which row is busy |
| `value` | the result of the last successful run; stays during later runs and when they fail |
| `error` | the error of the last run; `null` after a success and once a new run starts |
| `result` | how the last run ended: `{ input, value }` or `{ input, error }`, or `null` |

`started` (inputs), `succeeded` (values), `failed` (errors) and `settled` (results) emit as it happens. The state is already up to date when they do. `isActionSuccess` and `isActionFailure` tell the results in `settled` apart. A cancelled or replaced run does not settle.

A subscriber may start, cancel or reset the same action. That takes effect once everyone heard of the event at hand.

## Ending: `cancel`, `reset`, `dispose`

- **`cancel()`** stops the work going on and drops the waiting calls. The action can run again.
- **`reset()`** forgets the value, the error and the result. Runs going on go on.
- **`dispose()`** cancels, stops following `runs`, drops every later call, and completes the Observables once the last run settled. It is final.

An action without `runs` holds nothing between its runs, so it needs no `dispose()`.

### An owner that can come back

Some owners leave and return with the same objects: a React component under `StrictMode` mounts, unmounts and mounts again, a custom element can be moved in the document. A disposed action would stay dead. Such an owner calls `cancel()` when it leaves, and connects a stream of inputs itself instead of passing `runs`:

```ts
const save = action(sendDraft); // once per owner

function connect() {
  const subscription = drafts$.subscribe(save.run);

  return () => {
    subscription.unsubscribe();
    save.cancel();
  };
}
```

To read the state synchronously, as `useSyncExternalStore` asks for, subscribe and unsubscribe: the current state arrives during `subscribe`. It is the same object until something changes.

## Examples

**Read again on a signal.** The old value stays while it reads and when reading fails:

```ts
const members = action((_: unknown, { signal }) => api.get('/members', { signal }), {
  strategy: 'switch',
  runs: membersChanged$.pipe(startWith(null)),
});
```

**A periodic job** that skips a tick while it is running and survives failures:

```ts
const cleanup = action(() => deleteExpired(), { runs: timer(0, 60_000) });

cleanup.failed.subscribe(error => logger.error(error));
```

**One token renewal** for every request that needs it:

```ts
const renew = action(() => fetchToken(), { strategy: 'join' });

const token = await renew.call();
```

**Saving while someone types**, at most one request at a time and always the last text:

```ts
const save = action((text: string) => api.put('/draft', { text }), { strategy: 'trailing' });

editor.on('change', save.run);
```

## Types

`ActionInput<A>` and `ActionValue<A>` give the input and the result type of an action. `Action`, `ActionOptions`, `ActionWork`, `ActionContext`, `ActionStrategy`, `ActionState`, `ActionResult`, `ActionSuccess` and `ActionFailure` are exported as well.
