import { Directive, inject } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { NgForm } from '@angular/forms';
import { distinctUntilChanged, map } from 'rxjs';

/**
 * Emits a template-driven form's value whenever it changes, so a form that drives something live
 * (a filter, a search, a preview) needs no `(input)` / `(change)` handlers per control and no
 * view query of `NgForm` in the component.
 *
 * Put it on a `<form>` that has `NgForm` (any `<form>` in a component that imports `FormsModule`):
 *
 * ```html
 * <form (tngValueChange)="filters.next($event)">
 *   <select name="source" [ngModel]="''">…</select>
 *   <input type="search" name="actor" ngModel />
 * </form>
 * ```
 *
 * It emits `NgForm.value` on each change of a control's value, typed or set from the model,
 * including the start values the controls get from `[ngModel]`. A value equal (as JSON) to the one
 * emitted before is not emitted again. Validity does not matter: a filter applies what is typed;
 * use `(tngValidSubmit)` for values that must be valid.
 *
 * The value is `NgForm.value` as it is (typed `any`): the component that receives it states the
 * type it expects (e.g. a `Subject<Filter>`), and debounces it where that suits the use.
 */
@Directive({
  selector: 'form[tngValueChange]',
  exportAs: 'tngValueChange',
})
export class ValueChangeDirective {
  readonly #form = inject(NgForm, { self: true });

  /** The form's value on each change. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- NgForm.value is `any`; the receiver types it
  readonly #values = this.#form.form.valueChanges.pipe(
    map((): any => this.#form.value),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );

  /** Emits the form's value whenever it changes. */
  readonly valueChange = outputFromObservable(this.#values, { alias: 'tngValueChange' });
}
