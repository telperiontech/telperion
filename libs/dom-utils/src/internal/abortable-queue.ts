/**
 * A push-to-pull bridge: callbacks `push` values, a `for await` loop pulls them.
 *
 * Iteration ends as soon as the signal aborts, even while a `next()` is waiting.
 * With `latestOnly`, only the last value pushed while nobody waits is kept (for state, not for events).
 *
 * Internal to dom-utils: the async iterator APIs build on it.
 */
export class AbortableQueue<T> implements AsyncIterable<T> {
  static readonly #DONE: IteratorReturnResult<undefined> = { done: true, value: undefined };

  #items: readonly T[] = [];
  #waiting: ((result: IteratorResult<T, undefined>) => void) | undefined;

  /**
   * @param signal Ends the iteration when aborted
   * @param latestOnly Keep only the last value pushed while nobody waits
   */
  constructor(
    private readonly signal: AbortSignal,
    private readonly latestOnly = false,
  ) {
    signal.addEventListener('abort', () => this.#settle(AbortableQueue.#DONE), { once: true });
  }

  /**
   * Hands a value to the waiting `next()`, or keeps it for the next one; bound, so it can be passed as a callback
   */
  readonly push = (value: T): void => {
    if (this.#waiting) {
      this.#settle({ done: false, value });
    } else if (!this.signal.aborted) {
      this.#items = this.latestOnly ? [value] : [...this.#items, value];
    }
  };

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    for (let result = await this.#next(); !result.done; result = await this.#next()) {
      yield result.value;
    }
  }

  #next(): Promise<IteratorResult<T, undefined>> {
    const [first, ...rest] = this.#items;

    if (this.signal.aborted) {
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
