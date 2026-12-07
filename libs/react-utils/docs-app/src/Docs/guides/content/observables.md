## A stream as state

`useObservable(observable, initial)` subscribes on mount and keeps the latest value in React state. Until the stream emits, the component renders `initial`. When the component unmounts, the subscription ends.

```tsx
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { interval, map } from 'rxjs';

function Clock() {
  const now = useObservable(useConstant(() => interval(1000).pipe(map(() => new Date()))), new Date());

  return <time>{now.toLocaleTimeString()}</time>;
}
```

`useObservable` resubscribes whenever it gets a different Observable, so pass a stable one. Create it with `useConstant`, `useMemo` or outside the component, never inline: `interval(1000).pipe(…)` written in the render body would be a new stream on every render.

## A side effect per value

`useSubscribe(observable, observer, deps)` subscribes without keeping state: use it to log, to call an API, to write somewhere. The observer is a `next` callback or a full `{ next, error, complete }` object. The hook resubscribes when one of `deps` changes, so list the Observable and whatever the observer reads.

```tsx
useSubscribe(saves$, (draft) => api.save(draft), [saves$, api]);
```

## Events into streams

A `Subject` held by `useConstant` turns UI events into a stream. Everything else is an RxJS pipeline, and `useObservable` hands the result back to the render.

<!-- demo: observable -->

Unmount the clock and its `interval` stops: both `useObservable` and `useSubscribe` end their subscriptions with the component. Mounting it again starts a fresh one from zero, since `useConstant` creates the stream once per component instance.
