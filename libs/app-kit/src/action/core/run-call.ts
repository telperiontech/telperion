import { deferAbortable } from '@telperion/rx-utils/defer-abortable';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import { catchError, defaultIfEmpty, EMPTY, endWith, ignoreElements, map, type Observable, of, takeLast, takeUntil } from 'rxjs';

import type { ActionOptions, ActionSuccess, ActionWork } from '../action.types';
import type { Call } from './call';
import type { Command } from './lanes';

/**
 * Does the work of a call and tells how it went. Ends without a word, and aborts the work, when the call is dropped.
 */
export function doWork<Input, Result>(work: ActionWork<Input, Result>, call: Call<Input, Result>): Observable<Command<Input, Result>> {
  const { input } = call;

  return deferAbortable(signal => work(input, { signal })).pipe(
    takeLast(1),
    defaultIfEmpty(undefined as Result),
    map((value): Command<Input, Result> => ({ type: 'worked', call, success: { input, value } })),
    catchError((error: unknown) => of<Command<Input, Result>>({ type: 'settled', call, result: { input, error } })),
    takeUntil(call.reply),
  );
}

/**
 * Does what comes after the work of a call, then settles it, also when that fails
 */
export function doAfter<Input, Result>(
  after: NonNullable<ActionOptions<Input, Result>['after']>,
  call: Call<Input, Result>,
  success: ActionSuccess<Input, Result>,
): Observable<Command<Input, Result>> {
  return deferMaybeAsync(() => after(success.value, success.input)).pipe(
    ignoreElements(),
    catchError(() => EMPTY),
    endWith<Command<Input, Result>>({ type: 'settled', call, result: success }),
    takeUntil(call.reply),
  );
}
