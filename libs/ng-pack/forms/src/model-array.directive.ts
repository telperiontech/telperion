import { contentChildren, Directive, effect, forwardRef, inject, input, Input, linkedSignal, type OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ControlContainer, FormArray, FormGroup, NgModelGroup } from '@angular/forms';
import { map, merge, Subject } from 'rxjs';

import { ModelItemDirective } from './model-item.directive';

/**
 * The template-driven counterpart of `formArrayName`: collects its {@link ModelItemDirective} rows
 * into an array, in their order on the page, so a form yields `{ options: [{ … }, { … }] }` instead
 * of an object keyed by row ids.
 *
 * ```html
 * <div tngModelArray="options">
 *   @for (option of options; track option.id) {
 *     <fieldset tngModelItem>
 *       <input type="hidden" name="id" [ngModel]="option.id" />
 *       <input name="name" [ngModel]="option.name" required />
 *     </fieldset>
 *   }
 * </div>
 * ```
 *
 * Each row is a group of `ngModel` controls (and may hold `ngModelGroup`s or other arrays); a row's
 * id is one of its controls, e.g. a hidden input. Rows keep their validation, and moving, adding or
 * removing rows (an `@for` over changed data) moves, adds or removes their values.
 *
 * Rows can also live in the directive, so adding and removing them needs no state in the component:
 * give the start rows to `[tngModelArrayItems]`, draw `items()` and call `add()` / `remove()`:
 *
 * ```html
 * <div tngModelArray="options" [tngModelArrayItems]="field.options" #rows="tngModelArray">
 *   @for (option of rows.items(); track option) {
 *     <fieldset tngModelItem>
 *       <input name="name" [ngModel]="option.name" required />
 *       <button type="button" (click)="rows.remove(option)">Remove</button>
 *     </fieldset>
 *   }
 *   <button type="button" (click)="rows.add({ name: '' })">Add</button>
 * </div>
 * ```
 *
 * `items()` starts again from `[tngModelArrayItems]` whenever that input changes.
 */
@Directive({
  selector: '[tngModelArray]',
  exportAs: 'tngModelArray',
  providers: [{ provide: ControlContainer, useExisting: forwardRef(() => ModelArrayDirective) }],
})
export class ModelArrayDirective<T = unknown> extends NgModelGroup implements OnInit {
  /** The key of the array in its form or group. */
  // Decorator input: NgModelGroup's `name` is a plain property that the forms read
  @Input({ alias: 'tngModelArray', required: true }) override name = '';

  /** The start rows of {@link items}. */
  readonly source = input<readonly T[]>([], { alias: 'tngModelArrayItems' });

  /** The form control of the array: one `FormGroup` per row, in page order. */
  readonly array = new FormArray<FormGroup>([]);

  /** The form, group or row that holds the array. */
  readonly #parent = inject(ControlContainer, { host: true, skipSelf: true });

  private readonly rowDirectives = contentChildren(forwardRef(() => ModelItemDirective), { descendants: true });
  readonly #adds = new Subject<T>();
  readonly #removes = new Subject<T>();
  readonly #edit = toSignal(merge(
    this.#adds.pipe(map(item => (rows: readonly T[]) => [...rows, item])),
    this.#removes.pipe(map(item => (rows: readonly T[]) => rows.filter(row => row !== item))),
  ), { initialValue: null });

  /** The rows: `[tngModelArrayItems]` with the rows added and removed since it changed. */
  readonly items = linkedSignal<{ source: readonly T[]; edit: ((rows: readonly T[]) => readonly T[]) | null }, readonly T[]>({
    source: () => ({ source: this.source(), edit: this.#edit() }),
    computation: ({ source, edit }, previous) => (previous && previous.source.source === source && edit
      ? edit(previous.value)
      : source),
  });

  constructor() {
    super(
      inject(ControlContainer, { host: true, skipSelf: true }),
      [],
      [],
    );

    // The FormArray is a mutable model: keep its rows in the order of the page when rows move
    effect(() => {
      const rows = this.#rows().filter(row => this.array.controls.includes(row));

      if (rows.some((row, index) => this.array.controls[index] !== row) || rows.length !== this.array.length) {
        this.array.clear({ emitEvent: false });
        rows.forEach(row => this.array.push(row, { emitEvent: false }));
        this.array.updateValueAndValidity();
      }
    });
  }

  /** Adds a row to {@link items}, and marks the array dirty. */
  add(item: T): void {
    this.array.markAsDirty();
    this.#adds.next(item);
  }

  /** Removes a row from {@link items}, and marks the array dirty. */
  remove(item: T): void {
    this.array.markAsDirty();
    this.#removes.next(item);
  }

  /** Registers the array in its parent instead of the `FormGroup` an `ngModelGroup` registers. */
  override ngOnInit(): void {
    // Same microtask timing as NgForm, so the parent is registered before and the rows after
    Promise.resolve().then(() => {
      (this.#parent.control as FormGroup | null)?.registerControl(this.name, this.array);
      this.array.updateValueAndValidity({ emitEvent: false });
    });
  }

  /** Adds a row's group at its place on the page; called by {@link ModelItemDirective}. */
  insert(item: ModelItemDirective): void {
    const index = this.#rowItems()
      .filter(row => row === item || this.array.controls.includes(row.group))
      .indexOf(item);

    this.array.insert(index < 0 ? this.array.length : index, item.group);
  }

  /** Drops a row's group; called by {@link ModelItemDirective}. */
  drop(item: ModelItemDirective): void {
    const index = this.array.controls.indexOf(item.group);

    if (index >= 0) {
      this.array.removeAt(index);
    }
  }

  /** This array's rows (not those of arrays nested in them), in page order. */
  #rowItems(): ModelItemDirective[] {
    return this.rowDirectives().filter(item => item.parentArray === this);
  }

  /** The groups of this array's rows, in page order. */
  #rows(): FormGroup[] {
    return this.#rowItems().map(item => item.group);
  }
}
