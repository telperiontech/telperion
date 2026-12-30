import { DestroyRef, inject, untracked } from '@angular/core';
import { type ActionNotices, noticesOf as noticesOfAction } from '@telperion/app-kit/notices';
import type { ActionFailure, ActionSignal, ActionSuccess } from '@telperion/ng-pack/action-signal';
import { filter, map, merge, Observable, takeWhile } from 'rxjs';

/** What {@link noticesOf} says about an `actionSignal`: a failure also has its `message`, as the action words it */
export type ActionSignalNotices<Input, Value, SuccessNotice, FailureNotice> = ActionNotices<
  ActionSuccess<Input, Value>,
  ActionFailure<Input> & { readonly message: string },
  SuccessNotice,
  FailureNotice
>;

type Source<Input, Value> = Pick<ActionSignal<Input, Value>, 'settled' | 'pending' | 'describe'>;

/**
 * The notices of an `actionSignal`, for `follow()` of a `noticesSignal`: what is said each time a run ends. Both
 * outcomes are asked for; `null` says nothing, e.g. because the form shows the error itself.
 *
 * ```ts
 * toasts.follow([
 *   noticesOf(this.save, { success: 'Saved', failure: ({ message }) => ({ kind: 'error', text: message }) }),
 *   noticesOf(this.invite, { success: ({ value }) => `Invited ${value.email}`, failure: null }),
 * ]);
 * ```
 *
 * It ends with the injection context. A run that is still going on then, of an action that lives longer, is waited for:
 * "Saved" is said on the page somebody went to.
 *
 * @param action The action
 * @param words What to say
 * @param destroyRef Needed outside an injection context
 */
export function noticesOf<Input, Value, Notice>(
  action: Source<Input, Value>,
  words: ActionSignalNotices<Input, Value, Notice, Notice> & { failure: null },
  destroyRef?: DestroyRef,
): Observable<Notice>;
export function noticesOf<Input, Value, Notice>(
  action: Source<Input, Value>,
  words: ActionSignalNotices<Input, Value, Notice, Notice> & { success: null },
  destroyRef?: DestroyRef,
): Observable<Notice>;
export function noticesOf<Input, Value, SuccessNotice, FailureNotice>(
  action: Source<Input, Value>,
  words: ActionSignalNotices<Input, Value, SuccessNotice, FailureNotice>,
  destroyRef?: DestroyRef,
): Observable<SuccessNotice | FailureNotice>;
export function noticesOf<Input, Value, SuccessNotice, FailureNotice>(
  action: Source<Input, Value>,
  { success, failure }: ActionSignalNotices<Input, Value, SuccessNotice, FailureNotice>,
  destroyRef: DestroyRef = inject(DestroyRef),
): Observable<SuccessNotice | FailureNotice> {
  const words: ActionNotices<ActionSuccess<Input, Value>, ActionFailure<Input>, SuccessNotice, FailureNotice> = {
    success,
    failure: result => (typeof failure === 'function'
      ? (failure as (result: ActionFailure<Input> & { message: string }) => FailureNotice | null)({ ...result, message: action.describe(result.error) })
      : failure),
  };
  const over = () => destroyRef.destroyed && !untracked(action.pending);

  return merge(
    noticesOfAction(action, words).pipe(map(notice => ({ notice }))),
    // Runs that end say so after their notice, so that the last one is not cut off
    merge(action.settled, destroyedOnce(destroyRef)).pipe(map(() => null)),
  ).pipe(
    takeWhile(told => told !== null || !over()),
    filter(told => told !== null),
    map(({ notice }) => notice),
  );
}

function destroyedOnce(ref: DestroyRef): Observable<void> {
  return new Observable(subscriber => ref.onDestroy(() => subscriber.next()));
}
