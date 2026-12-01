import { computed, contentChildren, Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { filter, map, merge, ReplaySubject, scan, share, Subject, withLatestFrom } from 'rxjs';

import { CheckOptionDirective } from './check-option.directive';

/** A change of a check list's selection: a value written from the model, or one option (un)checked. */
type CheckListEdit =
  | { readonly kind: 'write'; readonly values: readonly unknown[] }
  | { readonly kind: 'toggle'; readonly value: unknown; readonly checked: boolean };

/**
 * Makes a group of checkboxes one form control whose value is the list of the checked options' values,
 * so a template-driven form yields `['a', 'c']` instead of `{ a: true, b: false, c: true }`.
 *
 * Put it with `ngModel` (and a `name`) on the element around the checkboxes, and mark each checkbox
 * with `tngCheckOption` and its `[value]`:
 *
 * ```html
 * <fieldset tngCheckList name="collectionIds" [ngModel]="field.collectionIds" required>
 *   @for (collection of collections; track collection.id) {
 *     <label><input type="checkbox" tngCheckOption [value]="collection.id" />{{ collection.name }}</label>
 *   }
 * </fieldset>
 * ```
 *
 * - The value lists the checked options in their order on the page; values written from the model
 *   that have no checkbox (yet) are kept after them, so nothing is lost while options load.
 * - `required` means at least one checked, `minlength`/`maxlength` count the checked options
 *   (Angular's validators measure lists).
 * - The control is touched when focus leaves the group; `disabled` disables every option.
 * - `null` (e.g. from `resetForm()`) is the empty list.
 */
@Directive({
  selector: '[tngCheckList]',
  exportAs: 'tngCheckList',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CheckListDirective), multi: true }],
  host: {
    'tng-check-list': '',
    '(focusout)': 'leaves.next($event)',
  },
})
export class CheckListDirective implements ControlValueAccessor {
  /** The selection after an edit: a write from the model replaces it, a toggle adds or drops one value. */
  private static applyEdit(selected: readonly unknown[], edit: CheckListEdit): readonly unknown[] {
    return edit.kind === 'write'
      ? edit.values
      : edit.checked
        ? (selected.includes(edit.value) ? selected : [...selected, edit.value])
        : selected.filter(value => value !== edit.value);
  }

  /** The selection in the order of the options, then the values that have no option. */
  private static ordered(selected: readonly unknown[], options: readonly unknown[]): unknown[] {
    return [
      ...options.filter(value => selected.includes(value)),
      ...selected.filter(value => !options.includes(value)),
    ];
  }

  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly options = contentChildren(CheckOptionDirective, { descendants: true });
  readonly #optionValues = computed(() => this.options().map(option => option.value()));

  readonly #writes = new Subject<readonly unknown[] | null>();
  readonly #toggles = new Subject<{ value: unknown; checked: boolean }>();
  readonly #disables = new Subject<boolean>();
  readonly #changeHandlers = new ReplaySubject<(value: unknown[]) => void>(1);
  readonly #touchHandlers = new ReplaySubject<() => void>(1);
  /** Focus leaving an element of the group (`focusout`). */
  protected readonly leaves = new Subject<FocusEvent>();

  /** The selection after each edit, and whether the user made it. */
  readonly #states = merge(
    this.#writes.pipe(map((values): CheckListEdit => ({ kind: 'write', values: values ?? [] }))),
    this.#toggles.pipe(map((toggle): CheckListEdit => ({ kind: 'toggle', ...toggle }))),
  ).pipe(
    scan(
      (state, edit) => ({ selected: CheckListDirective.applyEdit(state.selected, edit), byUser: edit.kind === 'toggle' }),
      { selected: [] as readonly unknown[], byUser: false },
    ),
    share(),
  );

  /** The checked values (in the order they were written or checked). */
  readonly selected = toSignal(this.#states.pipe(map(({ selected }) => selected)), { initialValue: [] as readonly unknown[] });

  /** The control's value: the checked values in the order of the options. */
  readonly value = computed(() => CheckListDirective.ordered(this.selected(), this.#optionValues()));

  /** Whether the form disabled the control. */
  readonly disabled = toSignal(this.#disables, { initialValue: false });

  constructor() {
    this.#states.pipe(
      filter(({ byUser }) => byUser),
      map(({ selected }) => CheckListDirective.ordered(selected, this.#optionValues())),
      withLatestFrom(this.#changeHandlers),
      takeUntilDestroyed(),
    ).subscribe(([value, onChange]) => onChange(value));

    this.leaves.pipe(
      filter(event => !this.#element.contains(event.relatedTarget as Node | null)),
      withLatestFrom(this.#touchHandlers),
      takeUntilDestroyed(),
    ).subscribe(([, onTouched]) => onTouched());
  }

  /** Checks or unchecks one option; called by {@link CheckOptionDirective} on each change. */
  toggle(value: unknown, checked: boolean): void {
    this.#toggles.next({ value, checked });
  }

  writeValue(value: readonly unknown[] | null): void {
    this.#writes.next(value);
  }

  registerOnChange(onChange: (value: unknown[]) => void): void {
    this.#changeHandlers.next(onChange);
  }

  registerOnTouched(onTouched: () => void): void {
    this.#touchHandlers.next(onTouched);
  }

  setDisabledState(disabled: boolean): void {
    this.#disables.next(disabled);
  }
}

