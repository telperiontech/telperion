import { Directive, forwardRef, inject, type OnDestroy, type OnInit } from '@angular/core';
import { ControlContainer, FormGroup, NgModelGroup } from '@angular/forms';

import { ModelArrayDirective } from './model-array.directive';

/**
 * A row of a {@link ModelArrayDirective}: groups its `ngModel` controls into one item of the array,
 * like an `ngModelGroup` without a name. Its place in the array is its place on the page.
 *
 * ```html
 * <fieldset tngModelItem>
 *   <input type="hidden" name="id" [ngModel]="option.id" />
 *   <input name="name" [ngModel]="option.name" required />
 * </fieldset>
 * ```
 */
@Directive({
  selector: '[tngModelItem]',
  exportAs: 'tngModelItem',
  providers: [{ provide: ControlContainer, useExisting: forwardRef(() => ModelItemDirective) }],
})
export class ModelItemDirective extends NgModelGroup implements OnInit, OnDestroy {
  /** The array this row belongs to. */
  readonly parentArray: ModelArrayDirective = inject(ModelArrayDirective);

  /** The row's form control. */
  readonly group = new FormGroup({});

  constructor() {
    super(
      inject(ControlContainer, { host: true, skipSelf: true }),
      [],
      [],
    );
  }

  override get control(): FormGroup {
    return this.group;
  }

  /**
   * The array's path and the row's index. A row that is not in the array (yet, or any more) gets an
   * index that finds nothing, so its controls neither register in nor remove from another row.
   */
  override get path(): string[] {
    const index = this.parentArray.array.controls.indexOf(this.group);

    return [...this.parentArray.path, index < 0 ? '' : String(index)];
  }

  /** Joins the array at its place on the page instead of registering a named group. */
  override ngOnInit(): void {
    // Same microtask timing as NgForm: after the array, before the row's own controls
    Promise.resolve().then(() => this.parentArray.insert(this));
  }

  override ngOnDestroy(): void {
    Promise.resolve().then(() => this.parentArray.drop(this));
  }
}
