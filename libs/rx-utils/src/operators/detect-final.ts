import { catchError, filter, ignoreElements, type OperatorFunction, take } from 'rxjs';

import { deferMaybeAsync } from '../defer-maybe-async';
import type { FinalErrorClassifier } from './retry-unless-final';

/**
 * Why the source failed, once, if its error is final: the reason `classify` gives it. Values and completion of the
 * source are dropped, and so is an error that `classify` has no reason for (`null` or `undefined`); the output then
 * just completes.
 *
 * Use it next to {@link retryUnlessFinal} on the same stream, to show why the stream stopped, e.g. "This call is
 * full", while the stream itself feeds the page.
 *
 * Shorthand for `ignoreElements()`, then `catchError` to `classify`'s first answer, without `null`/`undefined`.
 *
 * @example
 * ```ts
 * import { detectFinal, retryUnlessFinal } from '@telperion/rx-utils/operators';
 *
 * const events$ = sse.start(url).pipe(retryUnlessFinal(refusal, () => 2000), share());
 * const refused$ = events$.pipe(detectFinal(refusal)); // 'full' | 'refused', once
 * ```
 *
 * @param classify Why an error is final, or `null`/`undefined` for one that is not
 * @returns An operator that emits the reason of a final error and completes
 */
export function detectFinal<K>(classify: FinalErrorClassifier<K>): OperatorFunction<unknown, K> {
  return source => source.pipe(
    ignoreElements(),
    catchError((error: unknown) => deferMaybeAsync(() => classify(error)).pipe(
      take(1),
      filter((reason): reason is K => reason != null),
    )),
  );
}
