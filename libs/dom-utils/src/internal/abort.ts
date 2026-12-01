/**
 * A signal that aborts with the given one or when `stop` is called, for iterators that end on
 * their caller's signal and on their own `return()`
 *
 * Internal to dom-utils.
 */
export function stoppable(signal?: AbortSignal): readonly [stop: () => void, signal: AbortSignal] {
  const controller = new AbortController();
  const stop = () => controller.abort();

  // Not `AbortSignal.any`, which older browsers (and jsdom) lack; the listener goes once either side aborts
  signal?.aborted ? stop() : signal?.addEventListener('abort', stop, { once: true, signal: controller.signal });

  return [stop, controller.signal];
}

/**
 * Waits for a promise unless the signal aborts first: `{ value }` when it settles, `null` once aborted
 *
 * A rejection still rejects. The abort listener is removed once the promise settles.
 *
 * Internal to dom-utils.
 */
export function untilAborted<T>(promise: PromiseLike<T>, signal?: AbortSignal): Promise<{ value: T } | null> {
  const settled = new AbortController();
  const result = Promise.resolve(promise).then(value => ({ value }));
  const aborted = new Promise<null>(resolve =>
    signal?.aborted ? resolve(null) : signal?.addEventListener('abort', () => resolve(null), { once: true, signal: settled.signal }),
  );

  return Promise.race([result, aborted]).finally(() => settled.abort());
}
