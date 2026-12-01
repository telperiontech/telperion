import { Directive, inject, input } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NgForm } from '@angular/forms';
import { EMPTY, Observable, switchMap } from 'rxjs';

/**
 * Resets a template-driven form whenever an `Observable` emits, so "clear the form after it was
 * sent" stays in the template instead of a component method calling `form.resetForm()`.
 *
 * Put it on a `<form>` that has `NgForm`, and bind the stream that announces when to reset, e.g. the
 * successes of an `actionSignal` from `@telperion/ng-pack/action-signal`:
 *
 * ```html
 * <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">
 *   <input type="email" name="email" ngModel required email />
 *   <button type="submit">Invite</button>
 * </form>
 * ```
 *
 * Each emission calls `NgForm.resetForm()`: controls get `null` values and become pristine and
 * untouched again, and the form is no longer submitted. Emitted values are ignored. When the bound
 * stream changes, the directive follows the new one.
 */
@Directive({
  selector: 'form[tngResetOn]',
  exportAs: 'tngResetOn',
})
export class ResetOnDirective {
  readonly #form = inject(NgForm, { self: true });

  /** Resets the form on each emission. */
  readonly resetOn = input.required<Observable<unknown> | null | undefined>({ alias: 'tngResetOn' });

  constructor() {
    toObservable(this.resetOn).pipe(
      switchMap(resets => resets ?? EMPTY),
      takeUntilDestroyed(),
    ).subscribe(() => this.#form.resetForm());
  }
}
