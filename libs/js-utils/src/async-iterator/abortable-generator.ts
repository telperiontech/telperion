import { linkedAbortController } from '@telperion/js-utils/abort-signal/linked-abort-controller';

/**
 * #### Abortable Generator
 *
 * Wraps an async iterable that ends on a signal into an async generator that releases it reliably.
 *
 * `body` is called at once with `ended`, a signal that aborts when the caller's `signal` aborts, on `break`, on
 * `return()` (also before the first `next()` and while a `next()` is waiting) and when the iteration finishes.
 * Release what the body opens on `ended`. A plain function body can set up eagerly (e.g. start listening right away);
 * an `async function*` body starts on the first `next()`.
 *
 * `return()` aborts first, because `return()` of a plain async generator waits for a pending `next()`, which may
 * never settle (e.g. one that waits for the next event).
 *
 * * * *
 * Example:
 * ```typescript
 * import { AbortableQueue, abortableGenerator } from "@telperion/js-utils/async-iterator";
 *
 * function messages(port: MessagePort, { signal }: { signal?: AbortSignal } = {}) {
 *   return abortableGenerator(signal, ended => {
 *     const queue = new AbortableQueue<MessageEvent>({ signal: ended });
 *
 *     port.addEventListener('message', queue.push, { signal: ended });
 *     port.start();
 *
 *     return queue;
 *   });
 * }
 *
 * for await (const message of messages(port, { signal })) { ... }
 * ```
 * * * *
 * @param signal The caller's signal; aborting it ends the iteration at once
 * @param body Creates the iterable, given the signal that ends it
 * @returns An async generator of the body's values
 */
export function abortableGenerator<T>(signal: AbortSignal | undefined, body: (ended: AbortSignal) => AsyncIterable<T>): AsyncGenerator<T, void, undefined> {
  const controller = linkedAbortController(signal);
  const stop = () => controller.abort();
  const source = body(controller.signal);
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
