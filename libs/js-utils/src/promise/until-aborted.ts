/**
 * #### Until Aborted
 *
 * Waits for a promise unless the signal aborts first. Resolves with `{ value }` when the promise resolves first,
 * with `null` when the signal aborts first (at once, if it already has), and rejects when the promise rejects first.
 *
 * The promise itself keeps running: pass the signal to the work too when it can be cancelled, or clean up after
 * a late result (e.g. stop a media track that arrives after the abort). The abort listener is removed once settled.
 *
 * * * *
 * Example:
 * ```typescript
 * import { untilAborted } from "@telperion/js-utils/promise";
 *
 * const request = navigator.mediaDevices.getUserMedia({ video: true });
 * const opened = await untilAborted(request, signal);
 *
 * if (!opened) {
 *   request.then(stream => stream.getTracks().forEach(track => track.stop())); // nobody wants it any more
 * }
 * ```
 * * * *
 * @param promise The promise to wait for
 * @param signal Ends the wait when aborted; without one, the promise is awaited as it is
 * @returns `{ value }` of the promise, or `null` once aborted
 */
export function untilAborted<T>(promise: PromiseLike<T>, signal?: AbortSignal): Promise<{ value: T } | null> {
  const settled = new AbortController();
  const result = Promise.resolve(promise).then(value => ({ value }));
  const aborted = new Promise<null>(resolve =>
    signal?.aborted ? resolve(null) : signal?.addEventListener('abort', () => resolve(null), { once: true, signal: settled.signal }),
  );

  return Promise.race([result, aborted]).finally(() => settled.abort());
}
