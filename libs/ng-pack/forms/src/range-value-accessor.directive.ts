import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { filter, map, ReplaySubject, Subject, withLatestFrom } from 'rxjs';

/** The parts of a `<tp-range>` (`@telperion/elements/range`) the accessor uses. */
interface TpRange extends HTMLElement {
  value: number;
}

/**
 * Makes `<tp-range>` (from `@telperion/elements/range`) a form control, so it works with `ngModel`,
 * `formControl` and `formControlName` like a native `<input type="range">`.
 *
 * ```html
 * <tp-range name="volume" min="0" max="100" [ngModel]="volume()"></tp-range>
 * ```
 *
 * - The value is a number: the element's value, clamped to its bounds and snapped to its step.
 *   `null` (e.g. from `resetForm()`) puts the slider in the middle, as on a native range; a string
 *   from the model is read as a number.
 * - Every `input` of the user (each move of a drag, each key press) reports the new value. A written
 *   value never marks the control dirty.
 * - The control is touched when focus leaves the slider.
 * - `disabled` from the form sets the element's `disabled` attribute.
 */
@Directive({
  selector: 'tp-range[ngModel],tp-range[formControl],tp-range[formControlName]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RangeValueAccessorDirective), multi: true }],
  host: {
    '[attr.disabled]': 'disabled() ? "" : null',
    '(input)': 'inputs.next($event)',
    '(focusout)': 'leaves.next()',
  },
})
export class RangeValueAccessorDirective implements ControlValueAccessor {
  /** The element's value for a value of the model: a number, or none (the middle) for `null` and `undefined` */
  private static numeric(value: unknown): number {
    return value == null || value === '' ? NaN : Number(value);
  }

  readonly #element = inject<ElementRef<TpRange>>(ElementRef).nativeElement;

  readonly #writes = new Subject<unknown>();
  readonly #disables = new Subject<boolean>();
  readonly #changeHandlers = new ReplaySubject<(value: number) => void>(1);
  readonly #touchHandlers = new ReplaySubject<() => void>(1);
  /** `input` events reaching the element (its own, and any bubbling from content it projects). */
  protected readonly inputs = new Subject<Event>();
  /** Focus leaving the slider (`focusout`). */
  protected readonly leaves = new Subject<void>();

  /** Whether the form disabled the control. */
  protected readonly disabled = toSignal(this.#disables, { initialValue: false });

  constructor() {
    this.#writes.pipe(
      map(RangeValueAccessorDirective.numeric),
      takeUntilDestroyed(),
    ).subscribe(value => (this.#element.value = value));

    this.inputs.pipe(
      filter(event => event.target === this.#element),
      map(() => this.#element.value),
      withLatestFrom(this.#changeHandlers),
      takeUntilDestroyed(),
    ).subscribe(([value, onChange]) => onChange(value));

    this.leaves.pipe(
      withLatestFrom(this.#touchHandlers),
      takeUntilDestroyed(),
    ).subscribe(([, onTouched]) => onTouched());
  }

  writeValue(value: unknown): void {
    this.#writes.next(value);
  }

  registerOnChange(onChange: (value: number) => void): void {
    this.#changeHandlers.next(onChange);
  }

  registerOnTouched(onTouched: () => void): void {
    this.#touchHandlers.next(onTouched);
  }

  setDisabledState(disabled: boolean): void {
    this.#disables.next(disabled);
  }
}
