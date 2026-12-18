/**
 * A function returned by {@link concurrencyLimit}: runs tasks through it, at most `concurrency` at a time
 */
export interface ConcurrencyLimiter {
  /**
   * Runs the task as soon as a slot is free, or queues it until one is
   *
   * @param task Function that starts the work and returns its promise (or a plain value)
   * @returns The task's result once it has run
   */
  <T>(task: () => T | PromiseLike<T>): Promise<T>;

  /** Tasks running now */
  readonly active: number;

  /** Tasks waiting for a free slot */
  readonly pending: number;
}

/**
 * #### Concurrency Limit
 *
 * Creates a limiter that runs at most `concurrency` tasks at a time. Tasks beyond that wait in a queue and start
 * in the order they were given, each as soon as an earlier one settles (resolved or rejected).
 * A dependency-free equivalent of `p-limit`.
 *
 * Every task starts asynchronously (in a microtask at the earliest), so a task that throws synchronously
 * rejects its promise instead of throwing at the call site. Values below `1` (and `NaN`) count as `1`;
 * `Infinity` runs everything at once.
 *
 * * * *
 * Example:
 * ```typescript
 * import { concurrencyLimit } from "@telperion/js-utils/promise";
 *
 * const limit = concurrencyLimit(4);
 *
 * // Downloads all files, never more than 4 at once
 * const files = await Promise.all(urls.map(url => limit(() => fetch(url).then(response => response.blob()))));
 *
 * limit.active; // tasks running now
 * limit.pending; // tasks waiting for a slot
 * ```
 * * * *
 * @param concurrency How many tasks may run at the same time
 * @returns The limiter function, with `active` and `pending` counts
 */
export function concurrencyLimit(concurrency: number): ConcurrencyLimiter {
  const slots = Math.max(1, Math.floor(concurrency) || 1);
  const waiting: Array<() => void> = [];
  let active = 0;
  // A finishing task hands its slot straight to the next waiting one, so `active` only drops when nobody waits
  const acquire = (): Promise<void> => (active < slots ? Promise.resolve(void active++) : new Promise<void>(resolve => waiting.push(resolve)));
  const release = (): void => void (waiting.shift() ?? (() => active--))();
  const limit = <T>(task: () => T | PromiseLike<T>): Promise<T> => acquire().then(task).finally(release);

  return Object.defineProperties(limit as ConcurrencyLimiter, {
    active: { get: () => active },
    pending: { get: () => waiting.length },
  });
}
