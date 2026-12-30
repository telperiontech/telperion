## Work a user starts

A button that saves, removes or sends needs an "is it running" flag, a decision about the second press, a place for the error and an end when the component leaves. `useAction(work, options)` is those four things in one hook. The rules come from [`@telperion/app-kit/action`](https://www.npmjs.com/package/@telperion/app-kit), which has no framework in it; the hook gives the action to a component.

```tsx
import { useAction } from '@telperion/react-utils/hooks/action.hook';

const removing = useAction((userId: string) => api.removeMember(teamId, userId), { after: () => members.reload() });

<button disabled={removing.pending} onClick={() => removing.run(user.id)}>Remove</button>
{removing.error !== null && <p role="alert">{describe(removing.error)}</p>}
```

The work returns a Promise or an Observable. `after` is awaited before `pending` ends, so nobody sees the old list next to a free button.

<!-- demo: action -->

The hook returns the state of the action:

- `pending` tells whether a run is going on, and `inputs` which ones, e.g. to show which row is busy.
- `value` is the result of the last successful run. It stays during later runs and when they fail.
- `error` is the error of the last run: `null` after a success and once a new run starts.
- `result` tells how the last run ended, with its input.

## Overlapping starts

`strategy` decides what a start during a run does. `exhaust`, the default, ignores it. `switch` replaces the run, `concat` queues, `merge` runs both, `join` shares the run, and `trailing` keeps only the newest waiting start. With `by` the rule works per key, so one row does not block another:

```tsx
const saving = useAction((row: Row) => api.save(row), { by: row => row.id });

<button disabled={saving.inputs.some(({ id }) => id === row.id)} onClick={() => saving.run(row)}>Save</button>
```

The strategy is read once, on the first render.

## Starting and waiting

`run(input)` returns nothing and leaves the outcome to the state. `call(input)` returns a Promise with the result; it rejects with the error of the work, or with `ActionDropped` when the call was ignored, replaced or cancelled, also by unmounting. `cancel()` stops the runs, and `reset()` forgets the value and the error.

These methods, and the streams `started`, `succeeded`, `failed` and `settled`, are the same on every render. They work detached and are safe in dependency lists:

```tsx
useSubscribe(saving.succeeded, () => toast('Saved'), [saving.succeeded]);
```

## Closures are always fresh

Write `work`, `by` and `after` inline, without `useCallback`. Each is taken from the latest render when the action calls it: `work` as a run starts, `after` once its work succeeded.

## Reading with it

`runs` is an Observable of inputs that start runs by themselves. With `strategy: 'switch'` an action also carries a read: on mount, for a new team and on every reload. The old list stays while it reads and when reading fails.

```tsx
const members = useAction((id: string, { signal }) => api.members(id, { signal }), {
  strategy: 'switch',
  runs: useMemo(() => reload$.pipe(startWith(null), map(() => teamId)), [reload$, teamId]),
});

if (members.value === undefined && members.error === null) return <Spinner />;
```

`runs` is followed anew whenever it changes, so keep it stable with `useMemo` or `useConstant`: a new stream on every render that starts with a value would run the action on every render. Following starts in an effect, so the first render, also on a server, is not `pending` yet: ask for the missing value, as above.

There is no cache: two components that read the same thing send two requests.

## Leaving

When the component unmounts, the action is cancelled. An Observable is unsubscribed, and work that passes `signal` on, e.g. to `fetch`, stops as well. A Promise that does not listen to `signal` finishes in the background and its outcome is dropped, without its `after`. A run whose work already succeeded still finishes its `after`.

Under `StrictMode`, React mounts, unmounts and mounts every component again in development. The action survives that, but a run started on mount is cancelled and started once more.
