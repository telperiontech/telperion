import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { filter, map, merge, ReplaySubject, Subject, withLatestFrom } from 'rxjs';

/** The parts of a `<tp-select>` (`@telperion/elements/select`) the accessor uses. */
interface TpSelect extends HTMLElement {
  value: string;
  max: number;
}

/** The parts of a `<tp-select>` `change` event (`SelectChangeEvent`) the accessor uses. */
interface TpSelectChange extends Event {
  readonly value: string;
  readonly userInitiated?: boolean;
}

/**
 * Makes `<tp-select>` (from `@telperion/elements/select`) a form control, so it works with
 * `ngModel`, `formControl` and `formControlName` like a native `<select>`.
 *
 * ```html
 * <tp-select name="camera" [ngModel]="selected" (ngModelChange)="pick($event)" required>
 *   @for (camera of cameras(); track camera.deviceId) {
 *     <tp-option [value]="camera.deviceId">{{ camera.label }}</tp-option>
 *   }
 * </tp-select>
 * ```
 *
 * - The value is a string for a single-select and a `string[]` for a multi-select (`max` > 1);
 *   `null` (e.g. from `resetForm()`) clears the selection.
 * - Only the user's picks (by mouse or keyboard) report a change, as with a native `<select>`:
 *   a written value never marks the control dirty.
 * - The control is touched when focus leaves the select or its list closes.
 * - `disabled` from the form sets the element's `disabled` attribute.
 *
 * Needs `@telperion/elements` 9.6 or later, whose `change` event tells user picks apart.
 */
@Directive({
  selector: 'tp-select[ngModel],tp-select[formControl],tp-select[formControlName]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectValueAccessorDirective), multi: true }],
  host: {
    '[attr.disabled]': 'disabled() ? "" : null',
    '(change)': 'changes.next($event)',
    '(focusout)': 'leaves.next($event)',
    '(toggle)': 'toggles.next($event)',
  },
})
export class SelectValueAccessorDirective implements ControlValueAccessor {
  /** The element's comma-joined `value` for a value from the model. */
  private static joined(value: unknown): string {
    return value == null ? '' : Array.isArray(value) ? value.join(',') : String(value);
  }

  /** The model value for the element's comma-joined `value`: a list for a multi-select. */
  private static parsed(value: string, multiple: boolean): string | string[] {
    return multiple ? value.split(',').filter(Boolean) : value;
  }

  readonly #element = inject<ElementRef<TpSelect>>(ElementRef).nativeElement;

  readonly #writes = new Subject<unknown>();
  readonly #disables = new Subject<boolean>();
  readonly #changeHandlers = new ReplaySubject<(value: string | string[]) => void>(1);
  readonly #touchHandlers = new ReplaySubject<() => void>(1);
  /** `change` events reaching the element (its own, and any bubbling from content it projects). */
  protected readonly changes = new Subject<Event>();
  /** Focus leaving an element of the select (`focusout`). */
  protected readonly leaves = new Subject<FocusEvent>();
  /** The select's list opening or closing (`toggle`). */
  protected readonly toggles = new Subject<Event>();

  /** Whether the form disabled the control. */
  protected readonly disabled = toSignal(this.#disables, { initialValue: false });

  constructor() {
    this.#writes.pipe(
      map(SelectValueAccessorDirective.joined),
      takeUntilDestroyed(),
    ).subscribe(value => (this.#element.value = value));

    this.changes.pipe(
      filter((event): event is TpSelectChange => event.target === this.#element && (event as TpSelectChange).userInitiated === true),
      map(event => SelectValueAccessorDirective.parsed(event.value, this.#element.max > 1)),
      withLatestFrom(this.#changeHandlers),
      takeUntilDestroyed(),
    ).subscribe(([value, onChange]) => onChange(value));

    merge(
      this.leaves.pipe(filter(event => !this.#element.contains(event.relatedTarget as Node | null))),
      this.toggles.pipe(filter(event => event.target === this.#element && (event as ToggleEvent).newState === 'closed')),
    ).pipe(
      withLatestFrom(this.#touchHandlers),
      takeUntilDestroyed(),
    ).subscribe(([, onTouched]) => onTouched());
  }

  writeValue(value: unknown): void {
    this.#writes.next(value);
  }

  registerOnChange(onChange: (value: string | string[]) => void): void {
    this.#changeHandlers.next(onChange);
  }

  registerOnTouched(onTouched: () => void): void {
    this.#touchHandlers.next(onTouched);
  }

  setDisabledState(disabled: boolean): void {
    this.#disables.next(disabled);
  }
}
