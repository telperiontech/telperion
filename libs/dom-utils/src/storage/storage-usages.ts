import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { untilAborted } from '@telperion/js-utils/promise/until-aborted';

import { StorageUsage, storageUsage } from '@telperion/dom-utils/storage/storage-usage';

/**
 * Options of {@link storageUsages}
 */
export interface StorageUsagesOptions {
  /**
   * Milliseconds between the end of one read and the start of the next
   *
   * @default 30_000
   */
  interval?: number;

  /**
   * Ends the iteration when aborted, even while it waits for the next read
   */
  signal?: AbortSignal;
}

/**
 * Reads the origin's storage usage with `for await`, once right away and then every `interval`.
 *
 * - Each value is a {@link storageUsage} read. The browser fires no event when usage changes, so this polls.
 * - The wait starts after a read ends and the loop body asks for the next value, so slow reads and slow loops never pile up.
 * - Ends at once where the Storage API is unavailable, without a value.
 * - Aborting `signal`, `break` and `return()` end it at once and clear the timer.
 *
 * Works in windows, workers and Service Workers.
 *
 * ```ts
 * import { storageUsages } from '@telperion/dom-utils/storage/storage-usages';
 *
 * for await (const { percent } of storageUsages({ interval: 60_000, signal })) {
 *   if (percent > 80) await evictOldestChunks();
 * }
 *
 * // RxJS
 * const usage$ = fromAbortable(signal => storageUsages({ signal })); // @telperion/rx-utils/from-abortable
 * ```
 *
 * @param options The time between reads and the signal that ends the iteration
 * @returns An async generator of storage usages
 */
export function storageUsages({ interval = 30_000, signal }: StorageUsagesOptions = {}): AsyncGenerator<StorageUsage, void, undefined> {
  return abortableGenerator(signal, async function* (ended) {
    for await (const _ of ticks(interval, ended)) {
      const read = await untilAborted(storageUsage(), ended);

      if (!read?.value) return;

      yield read.value;
    }
  });
}

/**
 * Yields once right away, then each time `interval` has passed since the loop asked for the next value
 */
async function* ticks(interval: number, signal: AbortSignal): AsyncGenerator<void, void, undefined> {
  yield;

  while (await untilAborted(delay(interval, signal), signal)) yield;
}

/**
 * Resolves after `ms`; aborting `signal` clears the timer. The abort listener goes when the timer fires, so a long
 * iteration does not collect one per read.
 */
function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const fired = new AbortController();
    const timer = setTimeout(() => (fired.abort(), resolve()), ms);

    signal.addEventListener('abort', () => clearTimeout(timer), { once: true, signal: fired.signal });
  });
}
