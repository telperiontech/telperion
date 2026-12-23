import { AsyncSubject, catchError, concat, defer, EMPTY, finalize, mergeMap, NEVER, type Observable } from 'rxjs';

/**
 * Creates an Observable that holds an asynchronously created resource for as long as it is subscribed.
 *
 * Each subscription calls `create`, emits the resource once it is there and stays open. When the subscriber
 * leaves, `release` gets the resource: exactly once, at once when the resource is there, and as soon as it
 * arrives when the subscriber left while it was being created. So a mounted app, a camera track or a wake lock
 * that comes too late is still closed.
 *
 * Why not `using`: it needs the resource synchronously. Why not `from(promise).pipe(finalize(…))`: the finalizer
 * runs before a late resource exists, so nothing ever releases it.
 *
 * ```ts
 * import { acquire } from '@telperion/rx-utils/acquire';
 *
 * const lock$ = acquire(
 *   () => navigator.wakeLock.request('screen'),
 *   lock => lock.release(),
 * );
 *
 * // Held while the video plays
 * playing$.pipe(switchMap(playing => (playing ? lock$ : EMPTY))).subscribe();
 * ```
 *
 * - When `create` throws or rejects, the Observable errors with it and there is nothing to release. A failure
 *   after the subscriber left is dropped.
 * - When `release` throws or rejects, nobody is subscribed any more: the error is reported the way RxJS reports
 *   unhandled errors (`config.onUnhandledError`, or thrown on a new task). Catch inside `release` to handle it.
 * - Nothing waits for an asynchronous `release`: with `switchMap`, the next resource is created while the
 *   previous one may still be closing.
 *
 * @param create Creates the resource for one subscription. Its signal aborts when the subscriber leaves, so
 * work that can be cancelled may stop early
 * @param release Closes the resource; may return a Promise
 * @returns An Observable that emits the resource and never completes on its own
 */
export function acquire<T>(create: (signal: AbortSignal) => T | Promise<T>, release: (resource: T) => unknown): Observable<T> {
  return defer(() => {
    const controller = new AbortController();
    // Keeps the outcome for the finalizer below, and is not cancelled with the subscriber
    const resource$ = new AsyncSubject<T>();

    // An async function gives every outcome one form: a value, a Promise and a synchronous throw
    defer(async () => create(controller.signal)).subscribe(resource$);

    const released$ = resource$.pipe(
      catchError(() => EMPTY),
      mergeMap(async resource => release(resource)),
    );

    return concat(resource$, NEVER).pipe(
      finalize(() => {
        controller.abort();
        released$.subscribe();
      }),
    );
  });
}
