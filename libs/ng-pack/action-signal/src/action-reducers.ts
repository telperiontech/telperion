import { filter, merge, type Observable } from 'rxjs';

import { isActionFailure, isActionSuccess } from './action-result';
import type { ActionInput, ActionResult, ActionSignal, ActionValue } from './action-signal.types';
import { type ActionReducer, on } from './fold-actions';

/**
 * Any {@link ActionSignal}, whatever its input and result
 */
type AnyAction = ActionSignal<unknown, unknown>;

/**
 * One action, or several whose events update the state the same way
 */
type Actions<A extends AnyAction> = A | readonly A[];

/**
 * How the runs of the given actions ended, merged into one stream
 */
function settledOf<A extends AnyAction>(actions: Actions<A>): Observable<ActionResult<ActionInput<A>, ActionValue<A>>> {
  // Each action's `settled` emits its own results; through the constraint TypeScript reads them as `unknown`
  return merge(...([] as A[]).concat(actions).map(action => action.settled)) as Observable<
    ActionResult<ActionInput<A>, ActionValue<A>>
  >;
}

/**
 * Updates the state of `foldActions` with each successful run of the action(s). The input comes
 * along, so a `void` action (a `DELETE`) still says which record it removed. A failed run leaves
 * the state as it is.
 *
 * @example
 * ```ts
 * onSuccess(this.createSecret, (_held, secret) => secret)
 * onSuccess(this.revokeSecret, (held, _void, secretId) => (held?.id === secretId ? null : held))
 * onSuccess([this.issueToken, this.rotateToken], (_held, token) => token)
 * ```
 *
 * @param actions One action or several
 * @param fn The next state from the held one, the run's result and its input
 */
export function onSuccess<T, A extends AnyAction>(
  actions: Actions<A>,
  fn: (state: T, value: ActionValue<A>, input: ActionInput<A>) => NoInfer<T>,
): ActionReducer<T> {
  return on(settledOf(actions).pipe(filter(isActionSuccess)), (state: T, { value, input }) => fn(state, value, input));
}

/**
 * Updates the state of `foldActions` with each failed run of the action(s), e.g. to roll back an
 * update made by `onRun`
 *
 * @example
 * ```ts
 * onFailure(this.rename, (project, _error, { previousName }) => ({ ...project, name: previousName }))
 * ```
 *
 * @param actions One action or several
 * @param fn The next state from the held one, the run's error and its input
 */
export function onFailure<T, A extends AnyAction>(
  actions: Actions<A>,
  fn: (state: T, error: unknown, input: ActionInput<A>) => NoInfer<T>,
): ActionReducer<T> {
  return on(settledOf(actions).pipe(filter(isActionFailure)), (state: T, { error, input }) => fn(state, error, input));
}

/**
 * Updates the state of `foldActions` with each run of the action(s), whatever its outcome. Tell a
 * success from a failure with `isActionSuccess`.
 *
 * @example
 * ```ts
 * onSettled(this.save, (attempts, result) => [...attempts, result])
 * ```
 *
 * @param actions One action or several
 * @param fn The next state from the held one and how the run ended
 */
export function onSettled<T, A extends AnyAction>(
  actions: Actions<A>,
  fn: (state: T, result: ActionResult<ActionInput<A>, ActionValue<A>>) => NoInfer<T>,
): ActionReducer<T> {
  return on(settledOf(actions), fn);
}

/**
 * Updates the state of `foldActions` as each run of the action(s) starts, before its request is
 * sent: an optimistic update, which `onFailure` can roll back. A run the action's `strategy`
 * ignores (`exhaust`) never starts; a queued one (`concat`) starts when its turn comes.
 *
 * @example
 * ```ts
 * onRun(this.rename, (project, { name }) => ({ ...project, name }))
 * ```
 *
 * @param actions One action or several
 * @param fn The next state from the held one and the run's input
 */
export function onRun<T, A extends AnyAction>(
  actions: Actions<A>,
  fn: (state: T, input: ActionInput<A>) => NoInfer<T>,
): ActionReducer<T> {
  // Each action's `started` emits its own inputs; through the constraint TypeScript reads them as `unknown`
  const started = merge(...([] as A[]).concat(actions).map(action => action.started)) as Observable<ActionInput<A>>;

  return on(started, fn);
}
