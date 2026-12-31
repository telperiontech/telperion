import { inject, Injector, type Signal } from '@angular/core';
import { of, Subject } from 'rxjs';

import { type DialogAction, dialogOver } from './dialog-over';

/**
 * What a dialog is about, as a signal: its target while it is open, `null` while it is closed.
 *
 * - `open(target)` — opens it for `target`, or gives an open one another target; forgets the last result and error of its action
 * - `close()` — closes it; does nothing while it is closed. A run in flight goes on. A `queryDialog` closes once its route agrees
 * - `shown` — the target for the content: as the signal itself, but it stays until a dialog bound with
 *   `[tngDialog]` has left the screen, so the content does not vanish from a dialog that is fading out
 *
 * `open` and `close` are safe to pass around, they do not use `this`.
 *
 * @template T What the dialog is about; leave it out for a dialog about nothing in particular
 */
export type DialogSignal<T = void> = Signal<T | null> & {
  open(target: T): void;
  close(): void;
  readonly shown: Signal<T | null>;
};

/**
 * Creates the state of a dialog that asks about something: which item it is about, or `null` while it is closed.
 *
 * Give it the action the dialog runs: opening resets the action, so an old error is not shown again, and a
 * successful run closes the dialog. A failed run leaves it open, with its `message` on screen, to try again. Only a
 * run that was started since the dialog was opened closes it, not one that is still going on for an earlier target.
 *
 * It knows no dialog component. `[tngDialog]` binds it to an element with the interface of the native `<dialog>`;
 * bind any other by hand, to `dialog() !== null` and `dialog.close()`.
 *
 * @example
 * ```ts
 * readonly remove = actionSignal({ request: (id: string, { http }) => http.delete<void>(`/api/members/${id}`) });
 * readonly removing = dialogSignal<Member>(this.remove);
 * ```
 * ```html
 * <button (click)="removing.open(member)">Remove</button>
 *
 * <dialog [tngDialog]="removing">
 *   @if (removing.shown(); as member) {
 *     <p>Remove {{ member.name }}?</p>
 *     @if (remove.message(); as message) { <p role="alert">{{ message }}</p> }
 *     <button (click)="removing.close()">Keep</button>
 *     <button [disabled]="remove.pending()" (click)="remove.run(member.id)">Remove</button>
 *   }
 * </dialog>
 * ```
 *
 * @param action The action whose success closes the dialog
 * @param injector Needed outside an injection context
 */
export function dialogSignal<T = void>(action?: DialogAction, injector: Injector = inject(Injector)): DialogSignal<T> {
  const target = new Subject<T | null>();

  return dialogOver({ target, closing: of(false), open: next => target.next(next), close: () => target.next(null) }, action, injector);
}
