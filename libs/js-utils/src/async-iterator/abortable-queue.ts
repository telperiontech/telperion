/**
 * Options of {@link AbortableQueue}
 */
export interface AbortableQueueOptions {
  /**
   * Ends the iteration when aborted, even while a `next()` is waiting
   */
  signal: AbortSignal;

  /**
   * Keep only the last value pushed while nobody waits, for values that report a state rather than events to handle one by one
   *
   * @default false
   */
  latestOnly?: boolean;
}

/**
 * #### Abortable Queue
 *
 * A push-to-pull bridge: callbacks `push` values, a `for await` loop pulls them. Values pushed while the loop
 * body runs wait in order (or, with `latestOnly`, only the last one is kept). The iteration ends as soon as the
 * signal aborts, even while a `next()` is waiting; values pushed after that are dropped.
 *
 * Build async iterators over callback APIs with it (event listeners, observers), and release the source on the same signal.
 *
 * * * *
 * Example:
 * ```typescript
 * import { AbortableQueue } from "@telperion/js-utils/async-iterator";
 *
 * const controller = new AbortController();
 * const queue = new AbortableQueue<Event>({ signal: controller.signal });
 *
 * window.addEventListener('resize', queue.push, { signal: controller.signal });
 *
 * for await (const event of queue) {
 *   if (done(event)) controller.abort(); // ends the loop and removes the listener
 * }
 * ```
 * * * *
 */
export class AbortableQueue<T> implements AsyncIterable<T> {
  static readonly #DONE: IteratorReturnResult<undefined> = { done: true, value: undefined };

  readonly #signal: AbortSignal;
  readonly #latestOnly: boolean;
  #items: readonly T[] = [];
  #waiting: ((result: IteratorResult<T, undefined>) => void) | undefined;

  /**
   * @param options The signal that ends the iteration, and whether to keep only the latest value
   */
  constructor({ signal, latestOnly = false }: AbortableQueueOptions) {
    this.#signal = signal;
    this.#latestOnly = latestOnly;
    signal.addEventListener('abort', () => this.#settle(AbortableQueue.#DONE), { once: true });
  }

  /**
   * Hands a value to the waiting `next()`, or keeps it for the next one; bound, so it can be passed as a callback
   */
  readonly push = (value: T): void => {
    if (this.#waiting) {
      this.#settle({ done: false, value });
    } else if (!this.#signal.aborted) {
      this.#items = this.#latestOnly ? [value] : [...this.#items, value];
    }
  };

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    for (let result = await this.#next(); !result.done; result = await this.#next()) {
      yield result.value;
    }
  }

  #next(): Promise<IteratorResult<T, undefined>> {
    const [first, ...rest] = this.#items;

    if (this.#signal.aborted) {
      return Promise.resolve(AbortableQueue.#DONE);
    }

    if (this.#items.length) {
      this.#items = rest;

      return Promise.resolve({ done: false, value: first as T });
    }

    return new Promise(resolve => (this.#waiting = resolve));
  }

  #settle(result: IteratorResult<T, undefined>): void {
    const waiting = this.#waiting;

    this.#waiting = undefined;
    waiting?.(result);
  }
}
