import { inject, Injector, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, merge, type Observable, scan, skip } from 'rxjs';

/**
 * A stream of state updates for {@link foldActions}: each emission is a function from the held
 * state to the next one. Made with {@link on} or the action helpers built on it (`onSuccess`,
 * `onFailure`, `onRun`, `onSettled`, `onChange`).
 */
export type ActionReducer<T> = Observable<(state: T) => T>;

/**
 * Holds a state that the outcomes of actions (and other events) update: starts at `initial` and
 * folds every update of `reducers` into it, in the order they arrive. The state is only derived
 * (`merge` + `scan` + `toSignal`), never set from outside.
 *
 * Needs an injection context, like `actionSignal`; outside one, pass an `Injector`.
 *
 * @example
 * ```ts
 * // A secret shown once: kept after it is created, dropped when it is revoked
 * readonly issuedSecret = foldActions<IssuedRelaySecret | null>(null, [
 *   onSuccess(this.createSecret, (_held, secret) => secret),
 *   onSuccess(this.revokeSecret, (held, _void, secretId) => (held?.id === secretId ? null : held)),
 * ]);
 * ```
 *
 * @param initial The state before any update
 * @param reducers The updates, e.g. from {@link on}, `onSuccess` or `onChange`
 * @param injector Needed outside an injection context
 * @returns A signal of the folded state
 */
export function foldActions<T>(
  initial: T,
  reducers: readonly ActionReducer<T>[],
  injector: Injector = inject(Injector),
): Signal<T> {
  return toSignal(
    merge(...reducers).pipe(scan((state: T, reduce) => reduce(state), initial)),
    { initialValue: initial, injector },
  );
}

/**
 * Turns the values of a stream into updates for {@link foldActions}: each value gives the next
 * state from the held one. The building block of every other helper.
 *
 * @example
 * ```ts
 * readonly lastToast = foldActions<string | null>(null, [on(this.toasts$, (_held, text) => text)]);
 * ```
 *
 * @param source The values that update the state
 * @param fn The next state from the held one and a value
 */
export function on<T, V>(source: Observable<V>, fn: (state: T, value: V) => NoInfer<T>): ActionReducer<T> {
  return source.pipe(map(value => (state: T) => fn(state, value)));
}

/**
 * Updates the state of {@link foldActions} when a signal changes, e.g. drops a secret shown for a
 * project once another project is opened. The value the signal holds when it is first read is not
 * a change; every later value is.
 *
 * Needs an injection context (it uses `toObservable`); outside one, pass an `Injector`.
 *
 * @example
 * ```ts
 * onChange(this.projectId, () => null)
 * ```
 *
 * @param source The signal to follow
 * @param fn The next state from the held one and the signal's new value
 * @param injector Needed outside an injection context
 */
export function onChange<T, V>(
  source: Signal<V>,
  fn: (state: T, value: V) => NoInfer<T>,
  injector: Injector = inject(Injector),
): ActionReducer<T> {
  return on(toObservable(source, { injector }).pipe(skip(1)), fn);
}
