import { Directive, ElementRef, inject } from '@angular/core';
import { outputFromObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgForm } from '@angular/forms';
import { filter, map, share, tap } from 'rxjs';

/**
 * Emits a template-driven form's value on each **valid** submit, so the template does not repeat
 * `form.valid && submits.next(form.value)` and an invalid form cannot slip through.
 *
 * Put it on a `<form>` that has `NgForm` (any `<form>` in a component that imports `FormsModule`):
 *
 * ```html
 * <form (tngValidSubmit)="submits.next($event)">
 *   <input type="email" name="email" ngModel required email />
 *   <input type="password" name="password" ngModel required />
 *   <button type="submit">Sign in</button>
 * </form>
 * ```
 *
 * On each submit (`NgForm.ngSubmit`):
 *
 * - **valid** form: `tngValidSubmit` emits `NgForm.value`, once;
 * - **invalid** form: nothing is emitted, and the first invalid control (in document order) is focused;
 * - **both**: every control is marked as touched first, so fields show their errors even when nothing
 *   was edited, also an error that comes after a valid submit (e.g. `[tngRejectValue]` with a value
 *   the server refused);
 * - **pending** form (async validators still running): nothing happens.
 *
 * The value is `NgForm.value` as it is (typed `any`, like `NgForm.value`): the component that
 * receives it states the type it expects (e.g. a `Subject<LoginRequest>`) and converts it where it
 * uses it. Values are checked by the controls' validators (`required`, `min`, `type="number"`, …).
 */
@Directive({
  selector: 'form[tngValidSubmit]',
  exportAs: 'tngValidSubmit',
})
export class ValidSubmitDirective {
  /**
   * Controls Angular marks invalid (`NgControlStatus` adds `ng-invalid` to each control): focusable
   * elements, `<tp-select>`s and `<tp-fan>`s (`@telperion/elements`, whose `focus()` moves to their combobox),
   * and check lists (`tngCheckList`), which are focused through their first checkbox.
   */
  private static readonly INVALID_CONTROL = ':is(input, select, textarea, [tabindex], tp-select, tp-fan, [tng-check-list]).ng-invalid';

  /**
   * What to focus for an invalid control: the control itself, or in a check list its first invalid
   * checkbox (a list that is an `ngModelGroup` of checkboxes), else its first enabled one.
   */
  private static focusTarget(control: HTMLElement): HTMLElement | null {
    return control.hasAttribute('tng-check-list')
      ? control.querySelector<HTMLElement>('input.ng-invalid:not(:disabled)') ?? control.querySelector<HTMLElement>('input:not(:disabled)')
      : control;
  }

  readonly #form = inject(NgForm, { self: true });
  readonly #element = inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;

  /** The form's status at each submit. */
  readonly #submits = this.#form.ngSubmit.pipe(map(() => this.#form.status), share());

  /** The form's value on each valid submit. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- NgForm.value is `any`; the receiver types it
  readonly #validValues = this.#submits.pipe(filter(status => status === 'VALID'), map((): any => this.#form.value));

  /** Emits the form's value on each valid submit. */
  readonly validSubmit = outputFromObservable(this.#validValues, { alias: 'tngValidSubmit' });

  constructor() {
    // Subscribed before the output, so a form reset by its receiver stays untouched
    this.#submits.pipe(
      filter(status => status !== 'PENDING'),
      tap(() => this.#form.form.markAllAsTouched()),
      filter(status => status === 'INVALID'),
      takeUntilDestroyed(),
    ).subscribe(() => this.#focusInvalid());
  }

  /** Focuses the first invalid control. */
  #focusInvalid(): void {
    const control = this.#element.querySelector<HTMLElement>(ValidSubmitDirective.INVALID_CONTROL);

    (control && ValidSubmitDirective.focusTarget(control))?.focus();
  }
}
