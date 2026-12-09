import { type MonoTypeOperatorFunction, takeWhile } from 'rxjs';

/**
 * Passes values until the last one, then completes: the value `isLast` accepts is still emitted, as the final one.
 *
 * For a stream that ends with a message of its own (a "goodbye", a "removed", a final result), so the message
 * reaches the subscriber and the stream completes right after it. Shorthand for
 * `takeWhile((value, index) => !isLast(value, index), true)`, named for what it means.
 *
 * - Completes when the source completes without a last value; errors pass through.
 * - Pair it with {@link alongside} to stop the streams that run beside the session once the last value is out.
 *
 * @example
 * ```ts
 * import { untilLast } from '@telperion/rx-utils/operators';
 *
 * // The client still receives the "removed" event, then the stream closes
 * events$.pipe(untilLast(event => event.type === 'removed'));
 * ```
 *
 * @param isLast Whether a value is the last one
 * @returns An operator that emits up to and including the last value, then completes
 */
export function untilLast<T>(isLast: (value: T, index: number) => boolean): MonoTypeOperatorFunction<T> {
  return takeWhile((value: T, index: number) => !isLast(value, index), true);
}
