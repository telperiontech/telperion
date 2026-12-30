import { concat, defer, merge, type Observable, of, switchMap, take, timer } from 'rxjs';

import { awake$ } from './core/awake';

/** A timer of a browser cannot wait longer than about 24 days, so a long wait looks at the clock once a day */
const DAY = 86_400_000;

/**
 * `value` until `date`, `null` from then on: a facet that runs out. Only `null` when `date` has passed or is missing.
 *
 * The clock is looked at again when the page wakes up, as its timers stand still while the device sleeps.
 *
 * ```ts
 * facets: { recentSignIn: ({ recentUntil }) => validUntil(recentUntil, { until: recentUntil }) }
 * ```
 *
 * @param date A `Date`, or milliseconds since the epoch
 * @param value What holds until then
 */
export function validUntil<T>(date: Date | number | null | undefined, value: T): Observable<T | null> {
  const left = () => Number(date ?? 0) - Date.now();
  const ended$: Observable<null> = defer(() => (left() > 0
    ? merge(timer(Math.min(left(), DAY)), awake$).pipe(take(1), switchMap(() => ended$))
    : of(null)));

  return defer(() => (left() > 0 ? concat(of(value), ended$) : ended$));
}
