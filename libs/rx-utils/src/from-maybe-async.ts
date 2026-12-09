import { promisify } from '@telperion/js-utils/promise/promisify';
import { from, isObservable, type Observable } from 'rxjs';

/** A value given now, later (a Promise) or as a stream (an Observable) */
export type MaybeAsync<T> = T | Promise<T> | Observable<T>;

/**
 * Lifts a value, a Promise or an Observable into one Observable, so code that accepts all three
 * normalizes the input once at the edge and runs a single code path for every case.
 *
 * An Observable is returned as it is. A Promise emits its resolved value once and completes, or
 * errors when it rejects. Any other value is emitted once, whole, and completes: arrays, strings
 * and other iterables are not split into their items, as `from(input)` would do.
 *
 * ```ts
 * import { fromMaybeAsync } from '@telperion/rx-utils/from-maybe-async';
 *
 * fromMaybeAsync(42);                         // 42 |
 * fromMaybeAsync(Promise.resolve([1, 2]));    // [1, 2] |
 * fromMaybeAsync(of('a', 'b'));               // a b |
 * ```
 *
 * The input is taken as it is when called: a Promise is already running. Use
 * {@link deferMaybeAsync} to read the input on each subscription.
 *
 * @param input The value, Promise or Observable to lift
 * @returns The Observable of the input's values
 */
export function fromMaybeAsync<T>(input: MaybeAsync<T>): Observable<T> {
  return isObservable(input) ? input : from(promisify(input));
}
