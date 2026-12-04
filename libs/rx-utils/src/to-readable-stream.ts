import { Subscription, type Observable } from 'rxjs';

/**
 * Converts an Observable into a web `ReadableStream`, e.g. a `Response` body or a stream to pipe elsewhere.
 *
 * The stream subscribes to the Observable when it starts (on creation) and enqueues every value. The
 * Observable's error errors the stream, its completion closes it, and cancelling the stream (a reader's
 * `cancel()`, or a client that aborts the response) unsubscribes.
 *
 * There is no backpressure: values are queued as the Observable emits them, however slowly the stream is
 * read. Use it for sources a reader keeps up with (events, messages), not to produce data as fast as possible.
 *
 * Runs anywhere with web streams: browsers, workers and Service Workers, Deno, Bun, Node.js 18 or later.
 *
 * ```ts
 * import { interval, map, take } from 'rxjs';
 * import { toReadableStream } from '@telperion/rx-utils/to-readable-stream';
 *
 * const body = toReadableStream(interval(1000).pipe(take(3), map(i => `tick ${i}\n`)))
 *   .pipeThrough(new TextEncoderStream());
 *
 * new Response(body); // ends after three ticks; unsubscribes if the client aborts earlier
 * ```
 *
 * @param source The Observable whose values the stream gives out
 * @returns A ReadableStream of the Observable's values
 */
export function toReadableStream<T>(source: Observable<T>): ReadableStream<T> {
  // Shared by `start` and `cancel`, the two callbacks the stream gives
  const subscription = new Subscription();

  return new ReadableStream<T>({
    start: controller => {
      subscription.add(
        source.subscribe({
          next: value => controller.enqueue(value),
          error: error => controller.error(error),
          complete: () => controller.close(),
        }),
      );
    },
    cancel: () => subscription.unsubscribe(),
  });
}
