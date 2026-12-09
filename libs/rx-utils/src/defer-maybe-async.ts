import { defer, type Observable } from 'rxjs';

import { fromMaybeAsync, type MaybeAsync } from './from-maybe-async';

/**
 * Creates an Observable that calls `factory` on each subscription and lifts what it returns
 * (a value, a Promise or an Observable) with {@link fromMaybeAsync}.
 *
 * Nothing runs before subscription, and every subscriber gets a fresh call. When `factory` throws,
 * the Observable errors with that error instead of throwing to the caller, so synchronous failures,
 * rejected Promises and erroring Observables all reach the subscriber the same way.
 *
 * ```ts
 * import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
 *
 * type ConfigSource = () => Config | Promise<Config> | Observable<Config>;
 *
 * const config$ = (source: ConfigSource) => deferMaybeAsync(source);
 * ```
 *
 * @param factory Returns the value, Promise or Observable for one subscription
 * @returns The Observable of the factory's values
 */
export function deferMaybeAsync<T>(factory: () => MaybeAsync<T>): Observable<T> {
  return defer(() => fromMaybeAsync(factory()));
}
