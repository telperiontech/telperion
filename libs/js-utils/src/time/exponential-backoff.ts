/**
 * Options of {@link exponentialBackoff}
 */
export interface ExponentialBackoffOptions {
  /**
   * Milliseconds to wait before the first retry
   */
  initial: number;

  /**
   * Upper bound of the wait in milliseconds; the delay grows until it reaches this value
   */
  max: number;

  /**
   * How much the wait grows with each attempt
   *
   * @default 2
   */
  factor?: number;

  /**
   * Randomness added to the wait, so many clients that failed together don't retry together
   *
   * - `'none'`: the exact delay
   * - `'full'`: a random delay between `0` and the exact delay ("full jitter")
   *
   * @default 'none'
   */
  jitter?: 'none' | 'full';

  /**
   * Source of randomness for `jitter: 'full'`, returning a number in `[0, 1)`
   *
   * @default Math.random
   */
  random?: () => number;
}

/**
 * #### Exponential Backoff
 *
 * Creates a delay function for retries: `min(max, initial × factor^(attempt − 1))` milliseconds, optionally with jitter.
 *
 * The function takes the number of the attempt as its first parameter (`1` for the first retry), so it plugs into
 * every retry API that counts attempts: `retry` of js-utils, `delay` of `@telperion/sse`, and RxJS `retry`.
 * Attempts below `1` (e.g. `0` from `@telperion/sse` after a connection the server ended) wait as long as the first.
 *
 * * * *
 * Example:
 * ```typescript
 * import { retry } from "@telperion/js-utils/promise";
 * import { exponentialBackoff, seconds } from "@telperion/js-utils/time";
 *
 * const backoff = exponentialBackoff({ initial: seconds(1), max: seconds(10) }); // 1 s, 2 s, 4 s, 8 s, 10 s, 10 s…
 *
 * await retry(() => fetch(url), { count: 5, delay: backoff });
 * ```
 *
 * RxJS:
 * ```typescript
 * import { retry, timer } from "rxjs";
 *
 * source$.pipe(retry({ delay: (_error, attempt) => timer(backoff(attempt)), resetOnSuccess: true }));
 * ```
 *
 * `@telperion/sse`:
 * ```typescript
 * client.start(url, { delay: backoff });
 * ```
 * * * *
 * @param options Initial and maximum delay, growth factor and jitter
 * @returns A function from the attempt number to the milliseconds to wait
 */
export function exponentialBackoff({ initial, max, factor = 2, jitter = 'none', random = Math.random }: ExponentialBackoffOptions): (attempt: number) => number {
  const scale = jitter === 'full' ? random : () => 1;

  return attempt => Math.min(max, initial * factor ** (Math.max(attempt, 1) - 1)) * scale();
}
