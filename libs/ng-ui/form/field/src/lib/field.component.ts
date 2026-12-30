import { booleanAttribute, Component, input } from "@angular/core";
import { provideServiceDirective } from "@telperion/ng-pack/utils";

import { BaseFieldComponent } from "./base-field.component";
import { FieldService } from "./field.service";
import { FieldInfoComponent } from "./info.component";

/**
 * Labelled field wrapper for a single control (`ngModel`, or `tui-field-input` without one).
 *
 * The wrapper draws the border and focus ring, so it strips the projected control's own border and
 * outline and gives it the padding (`px-3 py-2`). Those control styles sit in `:where()`, which has
 * no specificity: a utility class on the control itself (e.g. `class="px-1"`) overrides them.
 *
 * A `<tp-select>` pads itself: the field hands it the same padding and no background, through its
 * `--tp-select-control-padding` and `--tp-select-control-background` (`--tp-select-button-*` before
 * `@telperion/elements` 11). So its whole box can be clicked and its panel is as wide as the field.
 * Set the variables on the select for others. One with a control of its own (`slot="control"`) is padded like any control.
 *
 * With `bare` the wrapper draws no box (no border, background or focus ring) and gives the control
 * no padding, for controls that are not a text box, such as `<tp-range>`: the label, the info line
 * and the error state stay, and the control shows its own focus.
 *
 * With `compact` the info line takes no space until it has a hint or an error to show, for a field in
 * a list row or a toolbar. Without a `label` the field draws none (and no `*`): give the control a
 * name of its own then, e.g. `[attr.aria-label]="'Role of ' + member.name"`.
 *
 * Accessibility (through {@link FieldLabelledControlDirective} and {@link FieldDescribedControlDirective}
 * on the projected control):
 * - The `label` names the control: `aria-labelledby` points at the legend. The required `*` is
 *   hidden from assistive technology, which hears `required` from the control itself.
 * - The info line under the field (`tui-field-info`, id `tui-field-info-N`) describes the control:
 *   `aria-describedby` points at it while it shows the hint or an error, and is left out otherwise.
 * - While the field shows its error, the control has `aria-invalid="true"`; otherwise it has none.
 * - A changed error is announced once: the error text sits in a polite live region of the info line.
 */
@Component({
  selector: "tui-field",
  imports: [FieldInfoComponent],
  providers: [provideServiceDirective(FieldService, FieldComponent)],
  template: `
    <fieldset class="flex flex-col gap-1">
      @if (label()) {
        <legend class="text-sm font-medium mb-1" [id]="labelId">
          {{ label() }}
          @if (isRequired()) {
            <span class="text-secondary-700" aria-hidden="true">*</span>
          }
        </legend>
      }
      <div field-input [class.bare]="bare()" class="
        flex bg-(--tui-field-background,Canvas) rounded-md border border-neutral outline outline-transparent transition
        group-[.focused]:outline-secondary group-[.focused]:border-secondary
        group-[.invalid]:border-danger group-[.invalid]:text-danger-600 group-[.invalid.focused]:outline-danger
        [&.bare]:bg-transparent [&.bare]:border-none [&.bare]:outline-none
        [:where(&>[class*='ng-'],&>[tui-field-input])]:border-none [:where(&>[class*='ng-'],&>[tui-field-input])]:outline-none
        [:where(&>[class*='ng-'],&>[tui-field-input])]:w-full [:where(&>[class*='ng-'],&>[tui-field-input])]:flex-1
        not-[.bare]:[:where(&>:is([class*='ng-'],[tui-field-input]):not(tp-select:not(:has(>[slot=control]))))]:px-3
        not-[.bare]:[:where(&>:is([class*='ng-'],[tui-field-input]):not(tp-select:not(:has(>[slot=control]))))]:py-2
        not-[.bare]:[--tp-select-control-padding:--spacing(2)_--spacing(3)] not-[.bare]:[--tp-select-control-background:transparent]
        not-[.bare]:[--tp-select-button-padding:--spacing(2)_--spacing(3)] not-[.bare]:[--tp-select-button-background:transparent]
        ">
        <ng-content></ng-content>
      </div>
    </fieldset>
    <tui-field-info></tui-field-info>
  `,
  host: {
    "class": "block group",
    "[class.invalid]": "showErrors()",
    "[class.focused]": "hasFocus()"
  }
})
export class FieldComponent extends BaseFieldComponent {
  private static nextLabelId = 0;

  override readonly labelId = `tui-field-label-${FieldComponent.nextLabelId++}`;
  override readonly describedById = BaseFieldComponent.infoId();

  /**
   * Draws no box around the control: no border, background or focus ring, and no padding for it.
   * The label, the info line and the error state stay. For controls that are not a text box, such as
   * `<tp-range>`, which shows its own focus.
   */
  readonly bare = input(false, { transform: booleanAttribute });

  /**
   * Gives the info line no height while it is empty, so the field is as high as its control (and
   * label). A hint or an error still shows, and makes the field grow.
   */
  override readonly compact = input(false, { transform: booleanAttribute });
}
