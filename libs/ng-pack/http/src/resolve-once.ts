import { asapScheduler, catchError, defer, map, type Observable, of, ReplaySubject, share, throwError, timer } from 'rxjs';

/**
 * A value from the injector, resolved on the first subscription and replayed to every later one.
 *
 * Resolving may meet a service that is still being created: the request comes from inside its own construction,
 * e.g. the `ApiAuth` depends on a service that sends a request while it is created. So a failed resolution is
 * tried once more a microtask later, when that construction has finished.
 *
 * When that fails too, the first error is replayed to every subscriber, now and later. Angular leaves a service
 * whose creation threw as "being created", so trying again would only report a circular dependency and hide
 * why it failed.
 *
 * @param resolve Gets the value, e.g. `() => injector.get(token)`
 */
export function resolveOnce<T>(resolve: () => T): Observable<T> {
  return defer(() => of(resolve())).pipe(
    catchError((error: unknown) => timer(0, asapScheduler).pipe(
      map(() => resolve()),
      catchError(() => throwError(() => error)),
    )),
    share({ connector: () => new ReplaySubject<T>(1), resetOnError: false, resetOnComplete: false, resetOnRefCountZero: false }),
  );
}
