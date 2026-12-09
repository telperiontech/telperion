import { distinctUntilChanged, map, type MonoTypeOperatorFunction, of, switchMap, timer } from 'rxjs';

/**
 * Lets `true` through at once and `false` only after it has held for `holdTime`: a hysteresis for flags
 * that should not flicker, e.g. "speaking" through the pauses between words, or "busy" between requests.
 *
 * - Emits only changes: repeated values are dropped.
 * - The first value passes at once, `true` or `false`.
 * - After that, a `true` passes at once; a `false` passes once no `true` came for `holdTime`. A `true`
 *   within that time cancels it, so the output stays `true`.
 * - A `false` still waiting when the source completes passes after its hold time, then the output
 *   completes; errors pass through at once.
 *
 * Shorthand for `distinctUntilChanged()`, then `switchMap` to the value at once or after `holdTime`,
 * then `distinctUntilChanged()` again.
 *
 * @example
 * ```ts
 * import { map } from 'rxjs';
 * import { exponentialMovingAverage, holdTrue } from '@telperion/rx-utils/operators';
 *
 * const speaking$ = level$.pipe(
 *   exponentialMovingAverage(0.5, 0),
 *   map(level => level >= 0.02),
 *   holdTrue(800),
 * );
 * ```
 *
 * @param holdTime How long a `false` must last before it passes, in milliseconds (or the scheduler's time unit in tests)
 * @returns An operator that emits `true` at once and `false` after it held
 */
export function holdTrue(holdTime: number): MonoTypeOperatorFunction<boolean> {
  return source => source.pipe(
    distinctUntilChanged(),
    switchMap((value, index) => (value || index === 0 ? of(value) : timer(holdTime).pipe(map(() => value)))),
    distinctUntilChanged(),
  );
}
