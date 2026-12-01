import { stoppable } from './abort';

/**
 * Runs an async generator that ends on a signal, aborted by the caller's `signal` and by the iteration's own end.
 *
 * `body` is called at once (an async generator function body still starts only on the first `next()`,
 * while a plain function can set up eagerly). It gets one signal, `ended`, which aborts when the caller's signal aborts, on `break`, on `return()`
 * (also before the first `next()` and while a `next()` is pending) and when the body finishes. Resources the
 * body opens are released on it. `return()` aborts first, because `return()` of a plain async generator waits
 * for a pending `next()`, which may never settle.
 *
 * Internal to dom-utils.
 */
export function abortableGenerator<T>(signal: AbortSignal | undefined, body: (ended: AbortSignal) => AsyncIterable<T>): AsyncGenerator<T, void, undefined> {
  const [stop, ended] = stoppable(signal);
  const source = body(ended);
  const iterator = (async function* () {
    try {
      yield* source;
    } finally {
      stop();
    }
  })();
  const close = iterator.return.bind(iterator);

  return Object.assign(iterator, { return: (value?: void | PromiseLike<void>) => (stop(), close(value)) });
}
