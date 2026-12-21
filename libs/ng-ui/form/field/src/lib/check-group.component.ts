import { Component, inject, signal } from "@angular/core";
import { NgModel } from "@angular/forms";
import { CheckListDirective } from "@telperion/ng-pack/forms";
import { provideServiceDirective } from "@telperion/ng-pack/utils";

import { BaseFieldComponent, type FieldInfoUnit } from "./base-field.component";
import { FieldService } from "./field.service";
import { FieldInfoComponent } from "./info.component";

/**
 * Labelled group of `tui-check-field`s: a fieldset whose legend looks like the label of a
 * `tui-field`, with an optional hint under the group.
 *
 * The group's hint replaces the hints of its checkboxes: their info line (and its height) is hidden
 * unless one shows an error, so the checkboxes sit close together.
 *
 * **As one control** (`ngModel` on the group): its value is the list of the checked values, from
 * checkboxes marked `tngCheckOption` with a `[value]` (`CheckListDirective` of
 * `@telperion/ng-pack/forms`). Validation, the error and the required marker come from that control,
 * like `tui-field`; `required` means at least one checked, `minlength` / `maxlength` count them:
 *
 * ```html
 * <tui-check-group label="Collections" name="collectionIds" [ngModel]="field.collectionIds" required>
 *   @for (collection of collections; track collection.id) {
 *     <tui-check-field [label]="collection.name">
 *       <input type="checkbox" tngCheckOption [value]="collection.id" />
 *     </tui-check-field>
 *   }
 * </tui-check-group>
 * ```
 *
 * **As a group** (`ngModelGroup` on it, `ngModel` on each checkbox): collects its checkboxes under one key:
 *
 * ```html
 * <tui-check-group label="Deploy" hint="Once the version is published" ngModelGroup="deploy">
 *   <tui-check-field label="staging"><input type="checkbox" name="staging" ngModel /></tui-check-field>
 *   <tui-check-field label="production"><input type="checkbox" name="production" ngModel /></tui-check-field>
 * </tui-check-group>
 * ```
 *
 * Accessibility: the group's info line (id `tui-field-info-N`) describes the fieldset with
 * `aria-describedby` while it shows the hint or an error, so screen readers read it on entering the
 * group. The checkboxes are described only by their own check field's error; `aria-invalid` is not
 * set on the fieldset (a group has no invalid state in ARIA), the error text says it.
 */
@Component({
  selector: "tui-check-group",
  imports: [FieldInfoComponent],
  hostDirectives: [CheckListDirective],
  providers: [provideServiceDirective(FieldService, CheckGroupComponent)],
  template: `
    <fieldset class="flex flex-col" [attr.aria-describedby]="describedBy()">
      @if (label()) {
        <legend class="text-sm font-medium mb-1">
          {{ label() }}
          @if (isRequired()) {
            <span class="text-(color:--color-secondary-700,var(--color-secondary))">*</span>
          }
        </legend>
      }
      <ng-content></ng-content>
    </fieldset>
    @if (hint() || control()) {
      <tui-field-info></tui-field-info>
    }
  `,
  host: {
    "class": "block [&_tui-check-field:not(.invalid)>tui-field-info]:hidden",
    "[class.invalid]": "showErrors()",
  }
})
export class CheckGroupComponent extends BaseFieldComponent {
  /** The group's own `ngModel`, when it is one control; none when it is an `ngModelGroup`. */
  protected override control = signal(inject(NgModel, { self: true, optional: true }) ?? undefined).asReadonly();

  override readonly lengthUnit: FieldInfoUnit = 'choices';
  override readonly describedById = BaseFieldComponent.infoId();
  protected override readonly describesControl = false;
}
