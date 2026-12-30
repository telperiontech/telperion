import { filter, map, type Observable } from 'rxjs';

import type { Action, ActionFailure, ActionSuccess } from '../action';
import { isActionSuccess } from '../action';

/** What is said about a result: always the same, what a function makes of it, or nothing (`null`) */
export type NoticeWords<Result, Input> = Input | null | ((result: Result) => Input | null);

/** What {@link noticesOf} says when a run succeeds and when it fails. Both are asked for: saying nothing is a decision too. */
export interface ActionNotices<Success, Failure, SuccessInput, FailureInput> {
  /** `null` when the page itself shows it */
  success: NoticeWords<Success, SuccessInput>;
  /** `null` when the error is shown where it happened, e.g. in the form */
  failure: NoticeWords<Failure, FailureInput>;
}

/**
 * The notices of an action, for `follow()`: what is said each time a run ends. A cancelled run says nothing.
 *
 * ```ts
 * notices.follow([
 *   noticesOf(save, { success: 'Saved', failure: ({ error }) => ({ kind: 'error', text: describe(error) }) }),
 *   noticesOf(invite, { success: ({ value }) => `Invited ${value.email}`, failure: null }), // the form shows the error
 * ]);
 * ```
 *
 * @param action An `action`, or anything with its `settled`
 * @param words What to say
 */
export function noticesOf<ActionInput, Value, Input>(
  action: Pick<Action<ActionInput, Value>, 'settled'>,
  words: ActionNotices<ActionSuccess<ActionInput, Value>, ActionFailure<ActionInput>, Input, Input> & { failure: null },
): Observable<Input>;
export function noticesOf<ActionInput, Value, Input>(
  action: Pick<Action<ActionInput, Value>, 'settled'>,
  words: ActionNotices<ActionSuccess<ActionInput, Value>, ActionFailure<ActionInput>, Input, Input> & { success: null },
): Observable<Input>;
export function noticesOf<ActionInput, Value, SuccessInput, FailureInput>(
  action: Pick<Action<ActionInput, Value>, 'settled'>,
  words: ActionNotices<ActionSuccess<ActionInput, Value>, ActionFailure<ActionInput>, SuccessInput, FailureInput>,
): Observable<SuccessInput | FailureInput>;
export function noticesOf<ActionInput, Value, SuccessInput, FailureInput>(
  { settled }: Pick<Action<ActionInput, Value>, 'settled'>,
  { success, failure }: ActionNotices<ActionSuccess<ActionInput, Value>, ActionFailure<ActionInput>, SuccessInput, FailureInput>,
): Observable<SuccessInput | FailureInput> {
  return settled.pipe(
    map((result): SuccessInput | FailureInput | null => (isActionSuccess(result) ? wordsFor(success, result) : wordsFor(failure, result))),
    filter((input): input is SuccessInput | FailureInput => input !== null),
  );
}

function wordsFor<Result, Input>(words: NoticeWords<Result, Input>, result: Result): Input | null {
  return typeof words === 'function' ? (words as (result: Result) => Input | null)(result) : words;
}
