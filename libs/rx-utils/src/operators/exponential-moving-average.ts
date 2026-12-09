import { type MonoTypeOperatorFunction, scan } from 'rxjs';

/**
 * Smooths a number stream with an exponential moving average: each value moves the average by
 * `alpha` of its distance to it (`average + (value - average) * alpha`).
 *
 * - `alpha` is the share of each new value, between 0 and 1: `1` passes the values unchanged, small
 *   values smooth more and react more slowly.
 * - Without `seed` the first value is the first average; with it the average starts from `seed`,
 *   e.g. `0` for a level that rises from silence.
 * - Emits one average per source value; completion and errors pass through.
 *
 * @example
 * ```ts
 * import { exponentialMovingAverage } from '@telperion/rx-utils/operators';
 *
 * // A microphone level that ignores single clicks
 * const smoothed$ = level$.pipe(exponentialMovingAverage(0.5, 0));
 * ```
 *
 * @param alpha The share of each new value in the average, between 0 and 1
 * @param seed The average before the first value; the first value itself when omitted
 * @returns An operator that emits the average after each source value
 */
export function exponentialMovingAverage(alpha: number, seed?: number): MonoTypeOperatorFunction<number> {
  // Without a seed there is no previous average: the value itself is, which makes it the first average
  return scan<number, number, number | undefined>((average, value) => {
    const previous = average ?? value;

    return previous + (value - previous) * alpha;
  }, seed);
}
