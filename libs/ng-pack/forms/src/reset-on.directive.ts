import { contentChildren, Directive, inject, input } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { type AbstractControl, FormArray, FormGroup, NgForm, NgModel } from '@angular/forms';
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
 *
 * `(ngModelChange)` hears of a reset only where it changes the bound state: `'empty'` reports `null`
 * for each control, so a two-way binding is cleared with it, while `'model'` reports nothing, as the
 * model has these values already. So a control that saves on `(ngModelChange)` can go back to its
 * value when saving failed, without saving again:
 *
 * ```html
 * <form [tngResetOn]="setRole.failed" tngResetTo="model">
 *   <select name="role" [ngModel]="member().role" (ngModelChange)="setRole.run($event)">…</select>
 * </form>
 * ```
 */
@Directive({
  selector: 'form[tngResetOn]',
  exportAs: 'tngResetOn',
})
export class ResetOnDirective {
  /** `reset()` passes its options on to `setValue()`, whose option this is; its own type leaves it out. */
  private static readonly QUIET: object = { emitViewToModelChange: false };

  /** The controls of a group or array that hold a value themselves, at any depth. */
  private static leaves(control: AbstractControl): AbstractControl[] {
    return control instanceof FormGroup || control instanceof FormArray
      ? Object.values<AbstractControl>(control.controls).flatMap(child => ResetOnDirective.leaves(child))
      : [control];
  }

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
    ({ empty: () => this.#form.resetForm(), model: () => this.#resetToModel() })[this.resetTo()]();
  }

  /**
   * Brings the bound values back without reporting them to `(ngModelChange)`: the model has them
   * already. Controls out of this template's reach (in a child component) are cleared as by `'empty'`.
   */
  #resetToModel(): void {
    const bound = new Map(this.models().map(model => [model.control as AbstractControl, model]));

    ResetOnDirective.leaves(this.#form.form).filter(control => !bound.has(control)).forEach(control => control.reset());
    bound.forEach(model => {
      model.control.reset(model.model, ResetOnDirective.QUIET);
      // What `ngModel` compares the next bound value with; reporting the value would have set it
      model.viewModel = model.model;
    });
    this.#form.form.reset(this.#form.form.getRawValue(), ResetOnDirective.QUIET);
    this.#clearSubmitted();
  }

  /**
   * Makes the form count as not submitted. Only `resetForm()` does that, and it resets the controls
   * too, reporting `null` for each: so it runs with an empty group in place of the form's own.
   */
  #clearSubmitted(): void {
    const { form } = this.#form;

    this.#form.form = new FormGroup({});
    this.#form.resetForm();
    this.#form.form = form;
  }
}
