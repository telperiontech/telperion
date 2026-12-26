# @telperion/rx-utils

[![npm version](https://badge.fury.io/js/%40telperion%2Frx-utils.svg)](https://badge.fury.io/js/%40telperion%2Frx-utils)
[![Build Status](https://github.com/telperiontech/telperion/actions/workflows/rx-utils.publish.yml/badge.svg)](https://github.com/telperiontech/telperion/actions/workflows/rx-utils.publish.yml)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/rx-utils.svg)](https://www.npmjs.com/package/@telperion/rx-utils)

Utility functions and operators for RxJS Observables.

**Documentation:** [open-source.telperion.tr/rx-utils](https://open-source.telperion.tr/rx-utils)

## Installation

```bash
npm install @telperion/rx-utils
```

## Features

This library provides useful utilities for working with RxJS Observables:

- **toAsyncIteratable**: Convert RxJS Observables to AsyncIterables for use with `for await...of` loops
- **makeAsyncIterator**: Create an AsyncIterator from an Observable
- **toReadableStream**: Convert an Observable into a web `ReadableStream`, e.g. a `Response` body
- **pluck**: RxJS operator that emits the value at a (nested) key path of the source object, with every key type-checked
- **mapTo**: RxJS operator that maps every value to the same constant, shorthand for `map(() => value)`
- **shareLast**: RxJS operator that shares the last emitted value without reference counting
- **subscribeWhen**: RxJS operator that subscribes to the source only once a boolean gate opens (e.g. once a peer is authenticated)
- **fromCallback**: Convert callback-based functions into Observables
- **fromMaybeAsync** / **deferMaybeAsync**: Lift a value, a Promise or an Observable into one Observable (arrays and strings stay whole), eagerly or per subscription
- **fromAbortable**: Convert an abortable async iterable into an Observable that aborts it on unsubscribe
- **acquire**: Hold an asynchronously created resource (a mounted app, a camera track, a wake lock) while subscribed and release it exactly once, even when it arrives too late
- **collectByKey**: RxJS operator that keeps a keyed collection (`ReadonlyMap`) from snapshots, upserts and removals
- **replayByKey**: Split a stream by key and replay the latest values of each key, like a `ReplaySubject` per key
- **cacheByKey**: A lazily filled cache of shared Observables by key that drops failed entries, so the next caller retries, and drops a value when a stream or timer you give says so
- **debounceTimeBuffer**: RxJS operator that buffers values and emits them as an array after a silence period
- **exponentialMovingAverage**: RxJS operator that smooths a number stream with an exponential moving average
- **auditFrame**: RxJS operator that lets through the latest value once per animation frame (pointer, scroll and resize streams that drive rendering)
- **holdTrue**: RxJS operator that lets `true` through at once and `false` only after it held for a time (hysteresis against flicker)
- **retryUnlessFinal** / **detectFinal**: RxJS operators that retry a stream until an error a classifier calls final, and turn that final error into its reason
- **untilLast**: RxJS operator that emits up to and including the last value of a session, then completes
- **alongside**: RxJS operator that runs background streams (keep-alive, lease renewal) beside the source and stops them when it completes
- **SerialQueue**: Run Observable- or promise-returning tasks one at a time, in subscription order
- **PacedQueue**: One line for all callers that moves at a rate (bytes, requests or messages per second), which can change at any time
- **Static extension**: Optionally extend Observable prototype with async iterator support

## API

### toAsyncIteratable

Converts an RxJS Observable into an AsyncIterable, allowing you to use `for await...of` loops with Observables.

```typescript
import { of } from 'rxjs';
import { toAsyncIteratable } from '@telperion/rx-utils/to-async-iteratable';

const observable = of(1, 2, 3);
const asyncIterable = toAsyncIteratable(observable);

for await (const value of asyncIterable) {
  console.log(value); // 1, 2, 3
}
```

**Parameters:**
- `observable: Observable<T>` - The Observable to convert

**Returns:**
- `AsyncIterable<T>` - An AsyncIterable that yields values from the Observable

### makeAsyncIterator

Creates an AsyncIterator from an Observable. This function is used internally by `toAsyncIteratable` but can also be used directly if you need more control over the iteration process.

- The Observable is subscribed on the first `next()` call, not when the iterator is created.
- Values that arrive while nobody is waiting are buffered and handed out in order.
- Completion resolves pending and later `next()` calls with `{ done: true }`; an error rejects them.
- `return()`, `throw()` and `Symbol.asyncDispose` (where the runtime has it) unsubscribe from the source.

```typescript
import { of } from 'rxjs';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

const observable = of(1, 2, 3);
const asyncIterator = makeAsyncIterator(observable);

// Manually iterate
const result1 = await asyncIterator.next(); // { value: 1, done: false }
const result2 = await asyncIterator.next(); // { value: 2, done: false }
const result3 = await asyncIterator.next(); // { value: 3, done: false }
const result4 = await asyncIterator.next(); // { value: undefined, done: true }
```

**Parameters:**
- `observable: Observable<T>` - The Observable to convert

**Returns:**
- `AsyncGenerator<T, void, void>` - An async iterator (and async iterable) that yields values from the Observable

### toReadableStream

Converts an Observable into a web `ReadableStream`, e.g. to answer a `fetch` from a Service Worker, Deno, Bun or Node.js with a streamed `Response` body.

- The stream subscribes to the Observable when it is created and enqueues every value.
- The Observable's error errors the stream; its completion closes it.
- Cancelling the stream (a reader's `cancel()`, or a client that aborts the response) unsubscribes from the Observable.
- **No backpressure:** values are queued as the Observable emits them, however slowly the stream is read. Use it for sources a reader keeps up with (events, messages), not to produce data as fast as possible.

```typescript
import { interval, map, take } from 'rxjs';
import { toReadableStream } from '@telperion/rx-utils/to-readable-stream';

const body = toReadableStream(interval(1000).pipe(take(3), map(i => `tick ${i}\n`)))
  .pipeThrough(new TextEncoderStream());

return new Response(body); // ends after three ticks; unsubscribes if the client aborts earlier
```

**Parameters:**
- `source: Observable<T>` - The Observable whose values the stream gives out

**Returns:**
- `ReadableStream<T>`

### pluck (Operator)

An RxJS operator that emits the value found by following one or more keys into each source value: `pluck('a', 'b')` emits `value?.a?.b`. A type-safe replacement for the deprecated RxJS `pluck` operator.

Every key is checked against the value at that point of the path, so a typo is a compile error. When a link on the way is `null` or `undefined`, the operator emits `undefined` and the emitted type includes it. Up to six keys are supported.

```typescript
import { of } from 'rxjs';
import { pluck } from '@telperion/rx-utils/operators';

of({ name: 'Alice', age: 30 }).pipe(
  pluck('name')
).subscribe(console.log);
// Output: "Alice"

of({ user: { name: { first: 'John' } } }).pipe(
  pluck('user', 'name', 'first')
).subscribe(console.log);
// Output: "John" (typed as string)
```

**Parameters:**
- `...keys` - The keys to follow, outermost first (one to six)

**Returns:**
- `OperatorFunction<T, PathValue<T, Keys>>` - An operator function that maps each source value to the value at the path. `PathValue` comes from `@telperion/extra-ts-types`

### mapTo (Operator)

An RxJS operator that maps every source value to the same constant: shorthand for `map(() => value)`. A typed, non-deprecated replacement for the RxJS `mapTo` operator. Every emission is the same reference, so use `map(() => ({ ... }))` when each one needs a fresh object.

```typescript
import { fromEvent } from 'rxjs';
import { mapTo } from '@telperion/rx-utils/operators';

const clicked$ = fromEvent(button, 'click').pipe(mapTo(true));
```

**Parameters:**
- `value: R` - The value to emit for every source value

**Returns:**
- `OperatorFunction<unknown, R>` - An operator function that emits `value` each time the source emits

### shareLast (Operator)

An RxJS operator that shares the last emitted value from the source Observable without reference counting. This is equivalent to `shareReplay({ refCount: false, bufferSize: 1 })`.

```typescript
import { interval } from 'rxjs';
import { take } from 'rxjs/operators';
import { shareLast } from '@telperion/rx-utils/operators/share-last';

const source = interval(1000).pipe(
  take(5),
  shareLast()
);

// First subscriber gets all values
source.subscribe(value => console.log('Subscriber 1:', value));

// Second subscriber (even if subscribed later) gets the last emitted value immediately
setTimeout(() => {
  source.subscribe(value => console.log('Subscriber 2:', value));
}, 3000);
```

**Returns:**
- `MonoTypeOperatorFunction<T>` - An operator function that shares the last emitted value

### subscribeWhen (Operator)

Delays the **subscription** to the source until `gate$` emits `true` for the first time. Shorthand for
`gate$.pipe(filter(Boolean), take(1), switchMap(() => source))`.

```typescript
import { subscribeWhen } from '@telperion/rx-utils/operators/subscribe-when';

// Pings start only once the peer is authenticated; nothing is sent if the peer closes first
heartbeat.ping$().pipe(subscribeWhen(authenticated$), takeUntil(closed$)).subscribe();
```

- Nothing is subscribed until the result is; then `gate$` is watched, and on its first `true` the source is subscribed
- `gate$` completing without a `true` completes the result without values; the source never starts
- Unsubscribing from the result unsubscribes from `gate$` or the source; the operator holds no subscription or state of its own
- Unlike `skipUntil`/`delayWhen` (subscribe at once, drop or delay values), a source that sends a request does not send it before the gate opens
- `gate$` should replay its current value (`BehaviorSubject`, `shareLast()`), or an earlier `true` is missed

**Parameters:**
- `gate$: Observable<boolean>` - Opens the gate with its first `true`

**Returns:**
- `MonoTypeOperatorFunction<T>`

### exponentialMovingAverage (Operator)

Smooths a number stream with an exponential moving average: each value moves the average by `alpha` of its distance to it, `average + (value - average) * alpha`.

```typescript
import { exponentialMovingAverage } from '@telperion/rx-utils/operators';

// A microphone level that ignores single clicks, rising from silence
const smoothed$ = level$.pipe(exponentialMovingAverage(0.5, 0));
```

- `alpha` is the share of each new value (0–1): `1` passes values unchanged, smaller values smooth more and react more slowly
- Without `seed` the first value is the first average; with it the average starts from `seed`
- One average per source value; completion and errors pass through

**Parameters:**
- `alpha: number` - The share of each new value in the average, between 0 and 1
- `seed?: number` - The average before the first value; the first value itself when omitted

**Returns:**
- `MonoTypeOperatorFunction<number>`

### auditFrame (Operator)

Lets through at most one value per animation frame: the latest value of the frame, just before the browser paints. For streams that drive rendering or layout reads, so the work runs once a frame however often the source fires.

```typescript
import { fromEvent, map } from 'rxjs';
import { auditFrame } from '@telperion/rx-utils/operators';

fromEvent<PointerEvent>(document, 'pointermove').pipe(
  auditFrame(),
  map(({ clientX, clientY }) => [clientX, clientY]),
).subscribe(([x, y]) => cursor.style.translate = `${x}px ${y}px`);
```

- The first value of a frame starts a wait for the next animation frame; the latest value by then is emitted
- When the source completes, a waiting value is emitted at its frame, then the output completes. A `takeUntil` placed **after** `auditFrame` drops that value; put it before when the last value must pass
- Shorthand for `auditTime(0, animationFrameScheduler)`. Keep the delay at 0: with any other delay the animation frame scheduler falls back to a plain timer and no longer waits for a frame
- Test it with `TestScheduler.run` and its `animate()` helper, which drives the animation frames

**Returns:**
- `MonoTypeOperatorFunction<T>`

### holdTrue (Operator)

Lets `true` through at once and `false` only after it has held for `holdTime`: a hysteresis for flags that should not flicker, such as "speaking" through the pauses between words.

```typescript
import { map } from 'rxjs';
import { exponentialMovingAverage, holdTrue } from '@telperion/rx-utils/operators';

const speaking$ = level$.pipe(
  exponentialMovingAverage(0.5, 0),
  map(level => level >= 0.02),
  holdTrue(800),
);
```

- Emits only changes; the first value passes at once, `true` or `false`
- After that, `true` passes at once; `false` passes once no `true` came for `holdTime`, and a `true` within that time cancels it
- A `false` still waiting when the source completes passes after its hold time, then the output completes; errors pass at once
- Shorthand for `distinctUntilChanged()` → `switchMap` to the value at once or after `timer(holdTime)` → `distinctUntilChanged()`

**Parameters:**
- `holdTime: number` - How long a `false` must last before it passes, in milliseconds

**Returns:**
- `MonoTypeOperatorFunction<boolean>`

### retryUnlessFinal (Operator)

Resubscribes after every error, after `delay(attempt, error)` milliseconds, except an error that `classify` calls final: that one passes on at once. Attempts count from 1 again after each value (`resetOnSuccess`), so a long-lived stream that fails now and then starts its back-off over.

```typescript
import { exponentialBackoff, seconds } from '@telperion/js-utils/time';
import { retryUnlessFinal, type FinalErrorClassifier } from '@telperion/rx-utils/operators';

// A refusal is final; network errors and server errors are retried
const refusal: FinalErrorClassifier<'full' | 'refused'> = error =>
  error instanceof RefusedError ? (error.status === 409 ? 'full' : 'refused') : null;

const events$ = connect(url).pipe(
  retryUnlessFinal(refusal, exponentialBackoff({ initial: seconds(1), max: seconds(30) })),
);
```

- `classify(error)` gives why an error is final (any value but `null`/`undefined`), or `null`/`undefined` to retry it. It may answer at once, with a Promise or with an Observable (its first value counts; none means "retry"), e.g. when the reason is in a response body that must be read first. The answer is lifted with `fromMaybeAsync`, so it arrives a microtask later even when given at once.
- An error thrown by `classify` passes on instead of the source's error.
- Shorthand for `retry({ delay: (error, attempt) => isFinal ? throwError(() => error) : timer(delay(attempt, error)), resetOnSuccess: true })`.

**Parameters:**
- `classify: FinalErrorClassifier<K>` - `(error: unknown) => K | null | undefined | Promise<…> | Observable<…>`
- `delay: (attempt: number, error: unknown) => number` - Milliseconds before the next attempt; `attempt` is 1 for the first retry

**Returns:**
- `MonoTypeOperatorFunction<T>`

### untilLast (Operator)

Passes values until the last one, then completes: the value `isLast` accepts is still emitted, as the final one. For a stream that ends with a message of its own (a "goodbye", a "removed"), so the message reaches the subscriber and the stream completes right after it.

```typescript
import { untilLast } from '@telperion/rx-utils/operators';

// The client still receives the "removed" event, then the stream closes
events$.pipe(untilLast(event => event.type === 'removed'));
```

- Shorthand for `takeWhile((value, index) => !isLast(value, index), true)`, named for what it means
- Completes with the source when no value is the last one; errors pass through

**Parameters:**
- `isLast: (value: T, index: number) => boolean` - Whether a value is the last one

**Returns:**
- `MonoTypeOperatorFunction<T>`

### detectFinal (Operator)

Why the source failed, once, if its error is final: the reason `classify` gives it. Values, completion and errors without a reason are dropped; the output then just completes. Use it beside `retryUnlessFinal` on the same (shared) stream, to show why the stream stopped.

```typescript
import { share } from 'rxjs';
import { detectFinal, retryUnlessFinal } from '@telperion/rx-utils/operators';

const events$ = connect(url).pipe(retryUnlessFinal(refusal, () => 2000), share());
const refused$ = events$.pipe(detectFinal(refusal)); // 'full' | 'refused', once
```

- Shorthand for `ignoreElements()` → `catchError` to the classifier's first answer, without `null`/`undefined`
- An error thrown by `classify` passes on

**Parameters:**
- `classify: FinalErrorClassifier<K>` - The same classifier as for `retryUnlessFinal`

**Returns:**
- `OperatorFunction<unknown, K>`

### alongside (Operator)

Runs background streams beside the source for as long as the source runs: their values are merged into the output, and they are unsubscribed when the source completes, so the output completes with it. For the work a session needs while it is open, such as a keep-alive, a lease renewal or a periodic sweep.

```typescript
import { ignoreElements, interval, map } from 'rxjs';
import { alongside, untilLast } from '@telperion/rx-utils/operators';

messages$.pipe(
  untilLast(message => message.type === 'removed'),
  alongside(
    interval(15_000).pipe(map(() => ({ type: 'heartbeat' }))),
    renewLease$.pipe(ignoreElements()),
  ),
);
```

- The source is subscribed once (`connect`) and the end of the background is derived from that subscription, so a synchronous source loses nothing and does not run twice
- The background is subscribed before the source is connected: synchronous background values come first
- A background stream that completes early does not end the output; one that errors errors the output (catch inside it to keep it running)
- An error of the source errors the output and stops the background; so does unsubscribing
- Pass streams whose values should not reach the output with `ignoreElements()`
- Shorthand for `connect(source$ => merge(source$, merge(...streams).pipe(takeUntil(source$.pipe(ignoreElements(), endWith(null))))))`

**Parameters:**
- `...streams: ObservableInput[]` - The streams to run while the source runs

**Returns:**
- `OperatorFunction<T, T | ObservedValueUnionFromArray<O>>`

### fromAbortable

Creates an Observable from an async iterable that ends on an `AbortSignal`. Every subscription calls the factory with a new signal, which is aborted when the subscriber leaves.

RxJS 7 `from(asyncIterable)` closes the iterator only when it yields its next value, so an iterator waiting for an event that never comes stays open forever. With an abortable iterable the abort ends the wait at once.

```typescript
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { mediaDevices } from '@telperion/dom-utils/media/media-devices';

const devices$ = fromAbortable(signal => mediaDevices({ signal }));
```

**Parameters:**
- `factory: (signal: AbortSignal) => AsyncIterable<T>` - Creates the iterable for one subscription; it must end once the signal aborts

**Returns:**
- `Observable<T>`

### acquire

Holds an asynchronously created resource for as long as the Observable is subscribed. It emits the resource once it is there and stays open; when the subscriber leaves, `release` gets the resource exactly once: at once when it is there, or as soon as it arrives when the subscriber left while it was being created.

RxJS `using` needs its resource synchronously, and `from(promise).pipe(finalize(…))` runs its finalizer before a late resource exists, so nothing would release it.

```typescript
import { acquire } from '@telperion/rx-utils/acquire';

const lock$ = acquire(
  () => navigator.wakeLock.request('screen'),
  lock => lock.release(),
);

// Held while the video plays
playing$.pipe(switchMap(playing => (playing ? lock$ : EMPTY))).subscribe();
```

**Parameters:**
- `create: (signal: AbortSignal) => T | Promise<T>` - Creates the resource for one subscription; the signal aborts when the subscriber leaves
- `release: (resource: T) => unknown` - Closes the resource; may return a Promise

**Returns:**
- `Observable<T>` that emits the resource and never completes on its own

**Notes:**
- When `create` throws or rejects, the Observable errors with it and nothing is released. A failure after the subscriber left is dropped.
- An error of `release` is reported as an unhandled RxJS error (`config.onUnhandledError`); catch it inside `release` to handle it.
- Nothing waits for an asynchronous `release`: with `switchMap`, the next resource is created while the previous one may still be closing.

### fromMaybeAsync

Lifts a value, a Promise or an Observable into one Observable. Code that accepts all three normalizes the input once at the edge and then runs a single code path, instead of branching per input kind.

An Observable is returned as it is, a Promise emits its resolved value (or errors when it rejects), and any other value is emitted once and completes. Arrays, strings and other iterables are emitted whole: plain `from(input)` would split them into their items.

```typescript
import { fromMaybeAsync, type MaybeAsync } from '@telperion/rx-utils/from-maybe-async';

fromMaybeAsync(42);                      // 42 |
fromMaybeAsync(Promise.resolve([1, 2])); // [1, 2] |
fromMaybeAsync(of('a', 'b'));            // a b |
```

**Parameters:**
- `input: MaybeAsync<T>` - `T | Promise<T> | Observable<T>`

**Returns:**
- `Observable<T>`

### deferMaybeAsync

Like `fromMaybeAsync`, but reads the input lazily: the factory is called on each subscription. A factory that throws gives an erroring Observable, so synchronous failures, rejected Promises and erroring Observables all reach the subscriber the same way.

```typescript
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';

type ConfigSource = () => Config | Promise<Config> | Observable<Config>;

const config$ = (source: ConfigSource) => deferMaybeAsync(source);
```

**Parameters:**
- `factory: () => MaybeAsync<T>` - Returns the value, Promise or Observable for one subscription

**Returns:**
- `Observable<T>`

### collectByKey (Operator)

Keeps a keyed collection up to date. Each source value is a snapshot (any iterable) that resets the collection; `upserts` add or replace values by key and `removals` drop keys. Every change emits a new `Map`, and emitted maps never change. `upserts` and `removals` are subscribed again for each snapshot, so pass hot streams.

```typescript
import { collectByKey } from '@telperion/rx-utils/operators';

const participants$ = snapshot$.pipe(
  map(state => Object.values(state.participants)),
  collectByKey({ key: participant => participant.id, upserts: joined$, removals: leftIds$ }),
);
```

**Returns:**
- `OperatorFunction<Iterable<V>, ReadonlyMap<K, V>>`

### replayByKey

Splits a stream by key and keeps the latest `bufferSize` values of each key, like a `ReplaySubject` per key. Behaves like RxJS `connectable`: nothing is buffered before `connect()`.

- A key's buffer starts with its first value or its first subscription, whichever comes first.
- A key from `removals` completes its buffer and drops it; a later value starts a new one.
- The source's completion or error ends every buffer, and every later `of()`.

```typescript
import { replayByKey } from '@telperion/rx-utils/replay-by-key';

const signals = replayByKey(signal$, { key: signal => signal.fromUserId, bufferSize: 64, removals: participantLeft$ });

signals.connect();
signals.of(participantId).subscribe(signal => peer.signal(signal));
```

**Returns:**
- `{ of(key: K): Observable<T>; connect(): Subscription }`

### cacheByKey

A lazily filled cache of Observables by key. Each entry is created once with `create` when first subscribed, shared and replayed (`shareReplay(1)`) to every later caller of its key. When creating it fails, its subscribers get the error and the entry drops itself, so the next `get()` tries again instead of replaying the error. Useful for expensive lookups per key, e.g. the discovery of an OIDC client per identity provider.

- `create` may return a Promise, an Observable or any other `ObservableInput`.
- `key` maps inputs to cache keys (the input itself by default), e.g. a config hashed into a string.
- `delete(input)` drops an entry so it is created again; current subscribers keep their value.
- `dropOn` says when a value is done: it gets the value and returns an Observable or a Promise, whose first value drops the entry. Without it, entries stay until they fail or are deleted. Completing without a value keeps the entry; an error drops it.

```typescript
import { cacheByKey } from '@telperion/rx-utils/cache-by-key';

const clients = cacheByKey((config: IdpConfig) => discover(config), {
  key: config => [config.issuer, config.clientId].join('|'),
});

clients.get(config).subscribe(client => client.authorizationUrl());
```

```typescript
import { filter, timer } from 'rxjs';

// for an hour
cacheByKey(loadPrice, { dropOn: () => timer(3_600_000) });

// for as long as the value itself says
cacheByKey(openSession, { dropOn: ({ expiresAt }) => timer(new Date(expiresAt)) });

// until something says it changed
cacheByKey(loadUser, { dropOn: ({ id }) => userChanged$.pipe(filter(changed => changed === id)) });
```

A pending `timer` keeps a Node.js process alive, holds at most about 24.8 days, and may run late after the computer slept: a value that must not be used past its time needs a check of its own.

**Returns:**
- `{ get(input: I): Observable<T>; delete(input: I): void; keys(): IterableIterator<K> }`

### fromCallback

Wraps a callback-based function into an RxJS Observable that emits once when the callback is invoked, then completes. An optional mapper function can transform the callback arguments before emission.

```typescript
import { fromCallback } from '@telperion/rx-utils/from-callback';

// Basic usage — emits callback arguments as a tuple
fromCallback<(value: string) => void>(cb => setTimeout(() => cb('hello'), 100))
  .subscribe(([value]) => console.log(value)); // 'hello'

// With a mapper to transform callback arguments
fromCallback<(err: Error | null, data: string) => void>(
  cb => someAsyncFn(cb),
  (_err, data) => data
).subscribe(content => console.log(content));
```

**Parameters:**
- `fn: (callback: C) => any` - A function that receives an internally-created callback. Invoke the callback to emit a value.
- `mapper?: M` *(optional)* - A function that transforms the callback arguments into the desired emission value. When omitted, the Observable emits the raw callback arguments as a tuple.

**Returns:**
- `Observable<Parameters<C>>` - When no mapper is provided, emits the callback arguments as a tuple.
- `Observable<ReturnType<M>>` - When a mapper is provided, emits the mapper's return value.

### debounceTimeBuffer (Operator)

An RxJS operator that buffers source Observable values and emits them as an array once a specified silence period (`dueTime`) has passed with no new emissions. Combines `buffer` and `debounceTime` internally.

```typescript
import { Subject } from 'rxjs';
import { debounceTimeBuffer } from '@telperion/rx-utils/operators';

const subject = new Subject<number>();

subject.pipe(
  debounceTimeBuffer(300)
).subscribe(console.log);

subject.next(1);
subject.next(2);
subject.next(3);
// After 300ms of silence: [1, 2, 3]
```

**Parameters:**
- `dueTime: number` - The timeout duration in milliseconds to wait for emission silence before emitting the buffered array.

**Returns:**
- `OperatorFunction<T, T[]>` - An operator function that emits arrays of buffered values from the source Observable.

### SerialQueue

Runs tasks one at a time, in the order they were subscribed: a task starts once every earlier one has completed, errored or been unsubscribed.

```typescript
import { SerialQueue } from '@telperion/rx-utils/serial-queue';

const queue = new SerialQueue();

// The second request starts only once the first has settled
queue.run(() => fetch('/api/a')).subscribe(response => console.log('a', response.status));
queue.run(() => fetch('/api/b')).subscribe(response => console.log('b', response.status));
```

- `run(task)` returns a cold Observable. Nothing is queued until it is subscribed, and every subscription queues the task again.
- `task` is a factory (`() => ObservableInput<T>`), so it may return an Observable, a promise or any other `ObservableInput`. It is called only when the task's turn comes.
- The subscriber receives the task's values, error and completion. An error goes to that subscriber only; the queue moves on to the next task.
- Unsubscribing while the task runs cancels it and starts the next one. Unsubscribing before its turn drops it: its factory is never called.
- `complete()` closes the queue: tasks already queued still run, and later `run()` subscriptions error at once. `closed` tells whether it has been called.

**Members:**
- `run<T>(task: () => ObservableInput<T>): Observable<T>` - Queues `task` on every subscription
- `complete(): void` - Stops accepting new tasks
- `closed: boolean` - Whether `complete()` has been called

### PacedQueue

One line that all callers share and that moves at a rate. Each `take(cost)` gets its turn after everyone who asked before, and passes once the line has had the time for its cost. The unit is yours: bytes, requests, messages.

```typescript
import { PacedQueue } from '@telperion/rx-utils/paced-queue';

// All uploads together send at most 1 MB per second
const line = new PacedQueue(1_000_000);

chunks$.pipe(concatMap(chunk => line.take(chunk.length).pipe(switchMap(() => send(chunk))))).subscribe();
```

- The rate is in units per second: a number, a promise, or an Observable that emits the current rate on subscribe and then its changes, such as a `BehaviorSubject`.
- **A change counts at once,** also for the cost that is being waited for: what is left of it goes at the new rate.
- `Infinity` sets no timer: a turn passes as soon as it comes. `0` pauses the line until the rate changes; only a cost of `0` still passes.
- `take` returns a cold Observable that emits once and completes. Unsubscribing leaves the line, also in the middle of the wait, and the next one starts.
- An error of the rate goes to the subscriber whose turn it is; the line moves on.
- The wait comes before the turn passes, and an idle line saves nothing up: there are no bursts.
- **Late timers make the line slower than the rate, never faster.** Browsers let timers of a hidden tab fire about once a second, so small costs go far below the rate there.

**Members:**
- `new PacedQueue(rate: MaybeAsync<number>, options?: { scheduler?: SchedulerLike })` - `asyncScheduler` by default
- `take(cost: number): Observable<void>` - Emits when the turn has passed

### Static Extension (Optional)

You can optionally import the static extension to add async iterator support directly to Observable instances:

```typescript
import { of } from 'rxjs';
import '@telperion/rx-utils/static/async-iterator';

const observable = of(1, 2, 3);

// Now you can use for await...of directly on observables
for await (const value of observable) {
  console.log(value); // 1, 2, 3
}
```

**Note:** This modifies the Observable prototype globally. Only import this if you want all Observable instances in your application to have async iterator support.

## Usage Examples

### Converting HTTP Responses to Async Iterables

```typescript
import { HttpClient } from '@angular/common/http';
import { toAsyncIteratable } from '@telperion/rx-utils/to-async-iteratable';

class DataService {
  constructor(private http: HttpClient) {}

  async *getData() {
    const response$ = this.http.get<any[]>('/api/data');
    const asyncIterable = toAsyncIteratable(response$);
    
    for await (const data of asyncIterable) {
      yield data;
    }
  }
}
```
## TypeScript Support

This library is written in TypeScript and provides full type definitions. All functions are properly typed for the best development experience.

## Dependencies

- `rxjs`: For Observable support
- `@telperion/js-utils`: For OpenPromise utility (used internally)
- `tslib`: TypeScript runtime helpers

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
