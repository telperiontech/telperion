import type { ActionFailure, ActionResult, ActionSuccess } from './action-signal.types';

/**
 * Whether a run succeeded: narrows an {@link ActionResult} to its {@link ActionSuccess}, also for a
 * `void` action whose value is `undefined`. Works as a `filter` predicate on `settled`.
 *
 * @example
 * ```ts
 * remove.settled.pipe(filter(isActionSuccess), map(({ input }) => input)); // ids of the removed rows
 * ```
 */
export function isActionSuccess<Input, Result>(result: ActionResult<Input, Result>): result is ActionSuccess<Input, Result> {
  return 'value' in result;
}

/**
 * Whether a run failed: narrows an {@link ActionResult} to its {@link ActionFailure}. Works as a
 * `filter` predicate on `settled`.
 */
export function isActionFailure<Input, Result>(result: ActionResult<Input, Result>): result is ActionFailure<Input> {
  return !isActionSuccess(result);
}
