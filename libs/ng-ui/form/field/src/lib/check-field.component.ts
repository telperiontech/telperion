import { Component, computed, inject } from "@angular/core";
import { provideServiceDirective } from "@telperion/ng-pack/utils";

import { BaseFieldComponent } from "./base-field.component";
import { CheckGroupComponent } from "./check-group.component";
import { FieldService } from "./field.service";
import { FieldInfoComponent } from "./info.component";

/**
 * A checkbox (or radio) with its label text next to it, and an info line under it.
 *
 * Accessibility (through {@link FieldDescribedControlDirective} on the projected control): the
 * control is named by the wrapping `<label>`; the info line (id `tui-field-info-N`) describes it
 * with `aria-describedby` while it shows the hint or an error; the control has
 * `aria-invalid="true"` while the field shows its error. In a `tui-check-group` the field's hint is
 * hidden, so only a shown error describes the control there.
 */
@Component({
  selector: "tui-check-field",
  imports: [FieldInfoComponent],
  providers: [provideServiceDirective(FieldService, CheckFieldComponent)],
  template: `
    <!-- The control is projected into the label, which the rule cannot see. -->
    <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
    <label class="flex items-center gap-1 cursor-pointer">
      <ng-content></ng-content>
      @if (label()) {
        <span>{{ label() }}</span>
      }
      @if (isRequired()) {
        <span class="text-(color:--color-secondary-700,var(--color-secondary))">*</span>
      }
    </label>
    <tui-field-info></tui-field-info>
  `,
  host: {
    "class": "group",
    "[class.invalid]": "showErrors()"
  }
})
export class CheckFieldComponent extends BaseFieldComponent {
  override readonly describedById = BaseFieldComponent.infoId();

  /** A group hides the info line of its check fields unless they show an error. */
  readonly #inGroup = inject(CheckGroupComponent, { optional: true, skipSelf: true }) !== null;

  protected override readonly showsHint = computed(() => !this.#inGroup && !!this.hint());
}
