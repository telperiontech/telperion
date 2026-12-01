import { contentChildren, Directive, inject, input } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NgForm, NgModel } from '@angular/forms';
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
 * Each emission calls `NgForm.resetForm()`: controls become pristine and untouched again, and the
 * form is no longer submitted. Emitted values are ignored. When the bound stream changes, the
 * directive follows the new one.
 *
 * The controls' values after a reset depend on `tngResetTo`:
 *
 * - `'empty'` (default): every control gets `null`;
 * - `'model'`: every control gets the value its `[ngModel]` binds now (an edit form shows the saved
 *   values again). A bare `ngModel` binds `''`, so its control gets `''`.
 */
@Directive({
  selector: 'form[tngResetOn]',
  exportAs: 'tngResetOn',
})
export class ResetOnDirective {
  readonly #form = inject(NgForm, { self: true });
  private readonly models = contentChildren(NgModel, { descendants: true });

  /** Resets the form on each emission. */
  readonly resetOn = input.required<Observable<unknown> | null | undefined>({ alias: 'tngResetOn' });

  /** The values controls get: `null` (`'empty'`), or their `[ngModel]` values (`'model'`). */
  readonly resetTo = input<'empty' | 'model'>('empty', { alias: 'tngResetTo' });

  constructor() {
    toObservable(this.resetOn).pipe(
      switchMap(resets => resets ?? EMPTY),
      takeUntilDestroyed(),
    ).subscribe(() => this.#reset());
  }

  #reset(): void {
    this.#form.resetForm();

    if (this.resetTo() === 'model') {
      this.models().forEach(model => model.control.reset(model.model));
    }
  }
}
