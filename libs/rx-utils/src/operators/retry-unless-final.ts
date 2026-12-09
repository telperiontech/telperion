import { defaultIfEmpty, type MonoTypeOperatorFunction, retry, switchMap, take, throwError, timer } from 'rxjs';

import { deferMaybeAsync } from '../defer-maybe-async';
import type { MaybeAsync } from '../from-maybe-async';

/**
 * Tells whether an error is final: why it is (any value but `null` or `undefined`, e.g. a reason code), or
 * `null`/`undefined` for an error worth retrying. It may answer at once, as a Promise or as an Observable (its first
 * value counts; one that completes without a value means "not final"), e.g. when the reason is in a response body
 * that must be read first. The answer is lifted with `fromMaybeAsync`, so even one given at once arrives a microtask
 * later.
 *
 * @example
 * ```ts
 * const refusal: FinalErrorClassifier<'full' | 'refused'> = error => sseHttpErrorResponse(error).pipe(
 *   map(response => response?.status === 409 ? 'full' : response?.status === 403 ? 'refused' : null),
 * );
 * ```
 */
export type FinalErrorClassifier<K> = (error: unknown) => MaybeAsync<K | null | undefined>;

/**
 * Resubscribes to the source after every error, after `delay(attempt, error)` milliseconds, except a final one:
 * an error that `classify` gives a reason for passes on at once.
 *
 * - Attempts count from 1 again after each value, so a long-lived stream (an event stream, a socket) that fails
 *   now and then starts its back-off over (`resetOnSuccess`).
 * - An error of `classify` itself passes on instead of the source's error.
 * - Pair it with {@link detectFinal} to turn the final error into a value.
 *
 * Shorthand for `retry({ delay: (error, attempt) => classify(error) ? throwError(() => error) : timer(delay(attempt)), resetOnSuccess: true })`
 * with `classify` lifted to an Observable.
 *
 * @example
 * ```ts
 * import { exponentialBackoff, seconds } from '@telperion/js-utils/time';
 * import { retryUnlessFinal } from '@telperion/rx-utils/operators';
 *
 * const events$ = sse.start('/api/rooms/42/events').pipe(
 *   retryUnlessFinal(refusal, exponentialBackoff({ initial: seconds(1), max: seconds(30) })),
 * );
 * ```
 *
 * @param classify Why an error is final, or `null`/`undefined` to retry it
 * @param delay Milliseconds to wait before the next attempt (or the scheduler's time unit in tests); `attempt` is 1
 *   for the first retry
 * @returns An operator that retries until a final error
 */
export function retryUnlessFinal<T, K>(
  classify: FinalErrorClassifier<K>,
  delay: (attempt: number, error: unknown) => number,
): MonoTypeOperatorFunction<T> {
  return retry({
    delay: (error: unknown, attempt) => deferMaybeAsync(() => classify(error)).pipe(
      take(1),
      defaultIfEmpty(null),
      switchMap(reason => (reason == null ? timer(delay(attempt, error)) : throwError(() => error))),
    ),
    resetOnSuccess: true,
  });
}
