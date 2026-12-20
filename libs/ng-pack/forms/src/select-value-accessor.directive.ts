import { computed, contentChildren, Directive, ElementRef, forwardRef, inject, Injector, input } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR, NgControl } from '@angular/forms';
import { combineLatest, filter, map, merge, ReplaySubject, share, shareReplay, Subject, withLatestFrom } from 'rxjs';

import { SelectOptionDirective } from './select-option.directive';

/** The parts of a `<tp-select>` or `<tp-fan>` (`@telperion/elements`) the accessor uses. */
interface TpSelect extends HTMLElement {
  value: string;
  /** Multi-select above 1; `<tp-fan>` has none. */
  max?: number;
}

/** The parts of a `<tp-select>` `change` event (`SelectChangeEvent`) the accessor uses. */
interface TpSelectChange extends Event {
  readonly value: string;
  readonly userInitiated?: boolean;
}

/** Compares an option's value with the form's value, as Angular's `compareWith` of a `<select>`. */
export type SelectCompareWith = (optionValue: unknown, value: unknown) => boolean;

/** The `ngValue` options of a select, and how their values are compared with the form's value. */
interface SelectOptionValues {
  readonly options: readonly (readonly [key: string, value: unknown])[];
  readonly compareWith: SelectCompareWith;
}

/**
 * Makes `<tp-select>` (from `@telperion/elements/select`) and `<tp-fan>` (from
 * `@telperion/elements/fan`) form controls, so they work with `ngModel`, `formControl` and
 * `formControlName` like a native `<select>`.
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
 * - With `[ngValue]` on the options ({@link SelectOptionDirective}), the value is the picked
 *   option's `ngValue` (a list of them for a multi-select): a boolean, a number, an object… A form
 *   value matches the option whose `ngValue` is the same (`Object.is`) or, with `[compareWith]`,
 *   the one that function accepts. Options with a plain `value` keep giving their string.
 * - Only the user's picks (by mouse or keyboard) report a change, as with a native `<select>`:
 *   a written value never marks the control dirty.
 * - The control is touched when focus leaves the select or its list closes.
 * - `disabled` from the form sets the element's `disabled` attribute.
 * - When the element settles on another value than the model's (`tp-value-settle`): `<tp-fan>`,
 *   which always has a selection, falling back to its first option for `null` or a value no option
 *   has, or a selected option going away, the model takes the element's value, without marking
 *   the control dirty or emitting `ngModelChange`. The form's value and the screen stay the same.
 *
 * Needs `@telperion/elements` 9.6 or later, whose `change` event tells user picks apart.
 */
@Directive({
  selector: 'tp-select[ngModel],tp-select[formControl],tp-select[formControlName],tp-fan[ngModel],tp-fan[formControl],tp-fan[formControlName]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectValueAccessorDirective), multi: true }],
  host: {
    '[attr.disabled]': 'disabled() ? "" : null',
    '(change)': 'changes.next($event)',
    '(focusout)': 'leaves.next($event)',
    '(toggle)': 'toggles.next($event)',
    '(tp-value-settle)': 'settles.next($event)',
  },
})
export class SelectValueAccessorDirective implements ControlValueAccessor {
  /** The element's comma-joined `value` for a value from the model: each value as its option's key, else as text. */
  private static joined(value: unknown, { options, compareWith }: SelectOptionValues): string {
    const values: readonly unknown[] = Array.isArray(value) ? value : value == null ? [] : [value];

    return values.map(item => options.find(([, optionValue]) => compareWith(optionValue, item))?.[0] ?? String(item)).join(',');
  }

  /** The model value for the element's comma-joined `value`: each key as its option's `ngValue`, a list for a multi-select. */
  private static parsed(value: string, multiple: boolean, { options }: SelectOptionValues): unknown {
    const valueOf = (key: string): unknown => options.find(([optionKey]) => optionKey === key)?.[1] ?? key;

    return multiple ? value.split(',').filter(Boolean).map(valueOf) : valueOf(value);
  }

  readonly #element = inject<ElementRef<TpSelect>>(ElementRef).nativeElement;
  /** Gets the control lazily: `NgControl` injects this accessor, so it cannot be injected here. */
  readonly #injector = inject(Injector);

  /**
   * Whether an option's `ngValue` is the form's value, e.g. `(a, b) => a?.id === b?.id` for objects
   * that are reloaded
   *
   * @default Object.is
   */
  readonly compareWith = input<SelectCompareWith>(Object.is);

  private readonly options = contentChildren(SelectOptionDirective, { descendants: true });
  readonly #optionValues = toObservable(computed((): SelectOptionValues => ({
    options: this.options().map(option => [option.key, option.ngValue()] as const),
    compareWith: this.compareWith(),
  })));

  readonly #writes = new Subject<unknown>();
  readonly #disables = new Subject<boolean>();
  readonly #changeHandlers = new ReplaySubject<(value: unknown) => void>(1);
  readonly #touchHandlers = new ReplaySubject<() => void>(1);
  /** `change` events reaching the element (its own, and any bubbling from content it projects). */
  protected readonly changes = new Subject<Event>();
  /** Focus leaving an element of the select (`focusout`). */
  protected readonly leaves = new Subject<FocusEvent>();
  /** The select's list opening or closing (`toggle`). */
  protected readonly toggles = new Subject<Event>();
  /** The element settling on its value (`tp-value-settle`). */
  protected readonly settles = new Subject<Event>();
  /** Values the model takes from the element without an edit (see {@link #modelKeys}). */
  readonly #corrections = new Subject<unknown>();

  /** Whether the element holds a list of values: a `<tp-select>` with `max` above 1. */
  get #multiple(): boolean {
    return (this.#element.max ?? 1) > 1;
  }

  /** Whether the form disabled the control. */
  protected readonly disabled = toSignal(this.#disables, { initialValue: false });

  /** The values the user picks. */
  readonly #picks = this.changes.pipe(
    filter((event): event is TpSelectChange => event.target === this.#element && (event as TpSelectChange).userInitiated === true),
    withLatestFrom(this.#optionValues),
    map(([event, optionValues]) => SelectValueAccessorDirective.parsed(event.value, this.#multiple, optionValues)),
    share(),
  );

  /** The model's latest value (written, picked or taken from the element) as the element's keys, again whenever the options change, e.g. load. */
  readonly #modelKeys = combineLatest([merge(this.#writes, this.#picks, this.#corrections), this.#optionValues]).pipe(
    map(([value, optionValues]) => SelectValueAccessorDirective.joined(value, optionValues)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor() {
    this.#modelKeys.pipe(
      filter(value => value !== this.#element.value),
      takeUntilDestroyed(),
    ).subscribe(value => (this.#element.value = value));

    // The element settled on another value than the model's: the model follows, without an edit.
    this.settles.pipe(
      filter(event => event.target === this.#element),
      withLatestFrom(this.#modelKeys, this.#optionValues),
      filter(([, keys]) => this.#element.value !== keys),
      map(([, , optionValues]) => SelectValueAccessorDirective.parsed(this.#element.value, this.#multiple, optionValues)),
      takeUntilDestroyed(),
    ).subscribe(value => {
      this.#corrections.next(value);
      this.#injector.get(NgControl, null)?.control?.setValue(value, { emitModelToViewChange: false });
    });

    this.#picks.pipe(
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

  registerOnChange(onChange: (value: unknown) => void): void {
    this.#changeHandlers.next(onChange);
  }

  registerOnTouched(onTouched: () => void): void {
    this.#touchHandlers.next(onTouched);
  }

  setDisabledState(disabled: boolean): void {
    this.#disables.next(disabled);
  }
}
