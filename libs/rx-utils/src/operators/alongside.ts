import {
  connect,
  endWith,
  ignoreElements,
  merge,
  type Observable,
  type ObservableInput,
  type ObservedValueUnionFromArray,
  type OperatorFunction,
  takeUntil,
} from 'rxjs';

/**
 * Runs `streams` beside the source for as long as the source runs: their values are merged into the output, and
 * they are unsubscribed when the source completes, so the output completes with it.
 *
 * For the work a session needs while it is open: a keep-alive, a lease renewal, a periodic sweep. They stop on their
 * own once the session ends (e.g. after its last message, see {@link untilLast}), without a flag or a subject to
 * signal it.
 *
 * - The source is subscribed once (`connect`), and the end of the background is derived from that subscription, so
 *   a synchronous source loses nothing and does not run twice.
 * - The background is subscribed before the source is connected: synchronous background values come first.
 * - A background stream that completes early does not end the output; one that errors errors the output (catch
 *   inside it to keep it running). An error of the source errors the output and stops the background.
 * - A stream whose values should not reach the output can be passed with `ignoreElements()`.
 *
 * Shorthand for
 * `connect(source$ => merge(source$, merge(...streams).pipe(takeUntil(source$.pipe(ignoreElements(), endWith(null))))))`.
 *
 * @example
 * ```ts
 * import { ignoreElements, interval, map } from 'rxjs';
 * import { alongside, untilLast } from '@telperion/rx-utils/operators';
 *
 * messages$.pipe(
 *   untilLast(message => message.type === 'removed'),
 *   alongside(
 *     interval(15_000).pipe(map(() => ({ type: 'heartbeat' }))),
 *     renewLease$.pipe(ignoreElements()),
 *   ),
 * );
 * ```
 *
 * @param streams The streams to run while the source runs
 * @returns An operator that emits the source's values and those of `streams`, and completes with the source
 */
export function alongside<T, O extends readonly ObservableInput<unknown>[]>(
  ...streams: [...O]
): OperatorFunction<T, T | ObservedValueUnionFromArray<O>> {
  // `merge` of a spread tuple loses the element types
  const background$ = merge(...streams) as Observable<ObservedValueUnionFromArray<O>>;

  return connect(source$ => merge(
    source$,
    background$.pipe(takeUntil(source$.pipe(ignoreElements(), endWith(null)))),
  ));
}
