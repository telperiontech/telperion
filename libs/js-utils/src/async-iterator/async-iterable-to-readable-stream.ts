import { abortableGenerator } from './abortable-generator';

/**
 * Options of {@link asyncIterableToReadableStream}
 */
export interface AsyncIterableToReadableStreamOptions {
  /**
   * Errors the stream with the signal's reason and releases the iterator (`return()`) when aborted
   */
  signal?: AbortSignal;
}

/**
 * #### Async Iterable to Readable Stream
 *
 * Converts an async iterable (an async generator, an `AbortableQueue`, a cursor over a database) into a web
 * `ReadableStream`, e.g. a `Response` body a Service Worker answers a `fetch` with.
 *
 * The stream is pull-based: it calls the iterator's `next()` only when the stream wants a value, so a slow reader
 * holds the source back (backpressure). Nothing is read ahead: the stream's high-water mark is 0, so
 * `next()` runs only while a read waits. The iterator's error errors
 * the stream and its end closes it. Cancelling the stream (a reader's `cancel()`, or a client that aborts the
 * response) and aborting `signal` call the iterator's `return()`, so the source releases what it holds; an aborted
 * `signal` also errors the stream with its reason.
 *
 * The iteration runs through {@link abortableGenerator}, so `return()` is always there, and a source built with it
 * sees its `ended` signal abort on cancel.
 *
 * Unlike `ReadableStream.from`, it runs the same way everywhere with web streams (browsers, workers and Service
 * Workers, Deno, Bun, Node.js 18 or later): `ReadableStream.from` is not available in every engine yet, and one
 * implementation for all keeps the behavior the same instead of branching on the engine.
 *
 * * * *
 * Example:
 * ```typescript
 * import { asyncIterableToReadableStream } from "@telperion/js-utils/async-iterator";
 *
 * async function* chunks(range: { start: number; end: number }) {
 *   for (let index = range.start; index <= range.end; index++) {
 *     yield await readChunk(index); // asked for only as the response body is read
 *   }
 * }
 *
 * new Response(asyncIterableToReadableStream(chunks({ start: 0, end: 9 })));
 * ```
 * * * *
 * @param source The async iterable whose values the stream gives out
 * @param options The signal that errors the stream and releases the iterator
 * @returns A ReadableStream of the iterable's values
 */
export function asyncIterableToReadableStream<T>(
  source: AsyncIterable<T>,
  { signal = new AbortController().signal }: AsyncIterableToReadableStreamOptions = {},
): ReadableStream<T> {
  const iterator = abortableGenerator(signal, () => source);
  const release = () => iterator.return().then(() => undefined);

  return new ReadableStream<T>({
    start: async controller => {
      signal.throwIfAborted();
      signal.addEventListener('abort', () => (controller.error(signal.reason), release()), { once: true });
    },
    pull: controller => iterator.next().then(result => (result.done ? controller.close() : controller.enqueue(result.value))),
    cancel: release,
  }, { highWaterMark: 0 });
}
