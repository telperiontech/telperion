import type { Signal } from '@angular/core';
import { defer, type Observable, of, Subject, switchMap, take } from 'rxjs';

/**
 * Whether an element shows a dialog's state on screen: `[tngDialog]` reports to it, and the `shown` of a
 * `dialogSignal` waits for it. Internal: a dialog bound by hand reports nothing, so nothing waits for it.
 */
export class DialogPresence {
  static readonly #of = new WeakMap<object, DialogPresence>();

  /** Keeps `presence` for a dialog's state, and returns the state */
  static attach<S extends object>(state: S, presence: DialogPresence): S {
    DialogPresence.#of.set(state, presence);

    return state;
  }

  /** The presence of a `dialogSignal` */
  static for(state: object): DialogPresence {
    return DialogPresence.#of.get(state)!;
  }

  readonly #showing = new Set<object>();
  readonly #leaving = new Subject<Observable<unknown>>();

  /** @param closing Whether a close of the dialog is being decided, so that an element that closed by itself waits */
  constructor(readonly closing: Signal<boolean>) {}

  /** `element` shows the dialog from now on */
  enter(element: object): void {
    this.#showing.add(element);
  }

  /** `element` was closed; it is off the screen once `gone` emits */
  leave(element: object, gone: Observable<unknown>): void {
    this.#showing.delete(element);
    this.#leaving.next(gone);
  }

  /** Emits once the dialog that is closing now has left the screen: at once when no element shows it */
  gone(): Observable<unknown> {
    return defer(() => (this.#showing.size ? this.#leaving.pipe(switchMap(gone => gone), take(1)) : of(null)));
  }
}
