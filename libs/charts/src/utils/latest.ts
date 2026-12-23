import { signal } from '@lit-labs/signals';

/** A readable signal */
export interface Readable<T> {
  get(): T;
}

/**
 * Lifts an async iterable (`cssValues`, `elementSize`) into a signal: the one place where values from an
 * async source enter the signal graph. The iteration ends when `abort` aborts; the signal keeps its last value.
 */
export function latest<T>(source: AsyncIterable<T>, initial: T): Readable<T> {
  const state = signal(initial);

  void (async () => {
    for await (const value of source) state.set(value);
  })().catch(() => undefined);

  return state;
}
