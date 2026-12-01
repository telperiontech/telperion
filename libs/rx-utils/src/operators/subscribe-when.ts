import { filter, type MonoTypeOperatorFunction, type Observable, switchMap, take } from 'rxjs';

/**
 * Delays the subscription to the source until `gate$` emits `true` for the first time.
 *
 * Nothing is subscribed until the result is: then `gate$` is watched, and on its first `true` the
 * gate subscription ends and the source is subscribed, its values, error and completion passed on.
 * When `gate$` completes without a `true` (e.g. the connection closed first), the result completes
 * without values and the source is never subscribed. Unsubscribing from the result unsubscribes
 * from whichever of the two is active; the operator keeps no subscription or state of its own.
 *
 * Unlike `skipUntil` or `delayWhen`, which subscribe at once and drop or delay values, this delays
 * the subscription itself: a source that sends a request does not send it before the gate opens.
 *
 * `gate$` should replay its current value (a `BehaviorSubject`, `shareLast()`), or a `true` emitted
 * before the subscription is missed.
 *
 * @example
 * ```ts
 * import { subscribeWhen } from '@telperion/rx-utils/operators/subscribe-when';
 *
 * // Sends pings only once the peer is authenticated; completes if the peer closes first
 * heartbeat.ping$().pipe(subscribeWhen(authenticated$), takeUntil(closed$)).subscribe();
 * ```
 *
 * @param gate$ Opens the gate with its first `true`
 * @returns An operator that subscribes to the source once the gate opens
 */
export function subscribeWhen<T>(gate$: Observable<boolean>): MonoTypeOperatorFunction<T> {
  return source => gate$.pipe(filter(Boolean), take(1), switchMap(() => source));
}
