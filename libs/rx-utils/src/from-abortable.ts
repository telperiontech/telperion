import { defer, finalize, from, type Observable } from 'rxjs';

/**
 * Creates an Observable from an async iterable that stops on an `AbortSignal`, and aborts it on unsubscribe.
 *
 * Each subscription calls `factory` with a new signal and emits what the iterable yields. When the
 * subscriber leaves (or the Observable errors or completes), the signal is aborted.
 *
 * Why not `from(asyncIterable)`: RxJS 7 closes the iterator only when it yields its next value, so an
 * iterator waiting for something that never comes (an event, a message) is never closed and keeps its
 * listeners and resources. With an abortable iterable, the abort ends the wait right away.
 *
 * ```ts
 * import { fromAbortable } from '@telperion/rx-utils/from-abortable';
 * import { mediaDevices } from '@telperion/dom-utils/media/media-devices';
 *
 * const devices$ = fromAbortable(signal => mediaDevices({ signal }));
 *
 * const subscription = devices$.subscribe(devices => console.log(devices));
 * subscription.unsubscribe(); // aborts: the `devicechange` listener is removed at once
 * ```
 *
 * @param factory Creates the iterable for one subscription; it must end (or throw) once the signal is aborted
 * @returns An Observable of the iterable's values
 */
export function fromAbortable<T>(factory: (signal: AbortSignal) => AsyncIterable<T>): Observable<T> {
  return defer(() => {
    const controller = new AbortController();

    return from(factory(controller.signal)).pipe(finalize(() => controller.abort()));
  });
}
