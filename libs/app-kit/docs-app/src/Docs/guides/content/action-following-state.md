## One state for everybody

`state` is an Observable of what the action is doing. It emits the current state on subscribe and then every change, to as many subscribers as you like. There is one state per action, also with `by`.

```ts
import { action } from '@telperion/app-kit/action';

const remove = action((id: string, { signal }) => api.delete(`/members/${id}`, { signal }));

remove.state.subscribe(({ pending, inputs, error }) => render({ pending, inputs, error }));
```

| `state` | |
| --- | --- |
| `pending` | whether a run is going on |
| `inputs` | the inputs of the runs going on, e.g. to show which row is busy; waiting calls are not in it |
| `value` | the result of the last successful run; stays during later runs and when they fail |
| `error` | the error of the last run; `null` after a success and once a new run starts |
| `result` | how the last run ended: `{ input, value }` or `{ input, error }`, or `null` |

`reset()` forgets the value, the error and the result. Runs going on go on.

## The state right now

The current state arrives during `subscribe`, so it can also be read synchronously. `currentValue` of [`@telperion/rx-utils`](/rx-utils) does that:

```ts
import { currentValue } from '@telperion/rx-utils/current-value';

const { pending } = currentValue(remove.state, null!);
```

It is the same object until something changes, as React's `useSyncExternalStore` asks for.

## Events

Next to the state there are four streams of what happens. They emit nothing on subscribe, and the state is already up to date when they emit.

| Stream | Emits |
| --- | --- |
| `started` | the input of each run as it starts |
| `succeeded` | the result of each successful run |
| `failed` | the error of each failed run |
| `settled` | how each run ended, with its input |

`isActionSuccess` and `isActionFailure` tell the results in `settled` apart, and work as `filter` predicates:

```ts
import { isActionSuccess } from '@telperion/app-kit/action';
import { filter, map } from 'rxjs';

const removedIds$ = remove.settled.pipe(filter(isActionSuccess), map(({ input }) => input));
```

A cancelled or replaced run does not settle.

A subscriber may start, cancel or reset the same action. That takes effect once everyone heard of the event at hand.

## run or call

- `run(input)` leaves the outcome to the state. A failure never becomes an unhandled rejection, so it is the one for a click handler.
- `call(input)` gives a Promise of this run's answer. It rejects with the error of the work, or with `ActionDropped` when the call was dropped.

Every method works detached: `ids.forEach(remove.run)`.

## After a success

`after(value, input)` is awaited before the run settles, so nobody sees the old list next to a finished action. A Promise is awaited until it resolves, an Observable until it completes.

```ts
const remove = action((id: string, { signal }) => api.delete(`/members/${id}`, { signal }), {
  after: () => members.reload(),
});
```

- **It cannot fail the run.** Its error is not reported either; handle it inside.
- **A cancel does not stop it.** `cancel()` and `dispose()` let it finish: the work is done and can't be taken back, so the run settles as usual. This matters when the reload removes the component that owns the action.
- **A replacement does.** With `switch`, a newer run stops it.

## Starting from a stream

`runs` is an Observable of inputs that start runs by themselves, next to `run()` and `call()`. Here an action reads a list, and reads it again whenever it changed. The old value stays while it reads and when reading fails:

```ts
const members = action((_: unknown, { signal }) => api.get('/members', { signal }), {
  strategy: 'switch',
  runs: membersChanged$.pipe(startWith(null)),
});
```

`runs` is followed from the start until it ends or the action is disposed.
