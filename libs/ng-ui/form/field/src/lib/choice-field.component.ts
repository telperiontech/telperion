import { Component } from "@angular/core";
import { provideServiceDirective } from "@telperion/ng-pack/utils";

import { BaseFieldComponent } from "./base-field.component";
import { FieldService } from "./field.service";
import { FieldInfoComponent } from "./info.component";

/**
 * Labelled field for one choice among a few: a segmented control of radios.
 *
 * Each option is a direct child `<label>` holding a radio bound with `ngModel` (all with the same
 * `name`, so they share one control) and its text. The radio is visually hidden and the label is
 * drawn as a segment; the checked one is filled. Validation, the error and the required marker come
 * from that shared control, like `tui-field`.
 *
 * The option styles sit in `:where()`, which has no specificity: a utility class on a label
 * overrides them, e.g. `class="has-checked:bg-danger"` to colour one option.
 */
@Component({
  selector: "tui-choice-field",
  imports: [FieldInfoComponent],
  providers: [provideServiceDirective(FieldService, ChoiceFieldComponent)],
  template: `
    <fieldset class="flex flex-col gap-1">
      @if (label()) {
        <legend class="text-sm font-medium mb-1">
          {{ label() }}
          @if (isRequired()) {
            <span class="text-secondary">*</span>
          }
        </legend>
      }
      <div field-options class="
        inline-flex w-fit overflow-hidden rounded-md border border-neutral bg-(--tui-field-background,var(--tp-color-white,white)) transition
        group-[.invalid]:border-danger
        [:where(&>label)]:relative [:where(&>label)]:flex [:where(&>label)]:items-center [:where(&>label)]:gap-1.5
        [:where(&>label)]:cursor-pointer [:where(&>label)]:select-none [:where(&>label)]:px-3 [:where(&>label)]:py-1.5
        [:where(&>label)]:text-sm [:where(&>label)]:transition
        [:where(&>label:not(:first-child))]:border-l [:where(&>label:not(:first-child))]:border-neutral
        [:where(&>label:hover)]:bg-neutral/10
        [:where(&>label:has(:checked))]:bg-secondary [:where(&>label:has(:checked))]:text-white
        [:where(&>label:has(:focus-visible))]:outline-2 [:where(&>label:has(:focus-visible))]:-outline-offset-2
        [:where(&>label:has(:focus-visible))]:outline-secondary
        [:where(&>label:has(:disabled))]:cursor-not-allowed [:where(&>label:has(:disabled))]:opacity-50
        [:where(&>label>input)]:sr-only
        ">
        <ng-content></ng-content>
      </div>
    </fieldset>
    <tui-field-info></tui-field-info>
  `,
  host: {
    "class": "block group",
    "[class.invalid]": "showErrors()"
  }
})
export class ChoiceFieldComponent extends BaseFieldComponent { }
