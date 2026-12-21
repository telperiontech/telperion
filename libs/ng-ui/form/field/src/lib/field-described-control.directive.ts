import { Directive, HostAttributeToken, computed, inject } from "@angular/core";

import { FieldService } from "./field.service";

/**
 * Describes a control projected into a field by the field's info line, and marks it invalid while
 * the field shows its error. Works for `<input>`, `<textarea>`, `<select>`, `<tp-select>`,
 * `<tp-fan>` (both forward `aria-describedby` to their combobox) and `<tp-range>` (the slider
 * itself) in `tui-field` and `tui-check-field`.
 *
 * What it sets:
 *
 * - `aria-describedby` points at the field's `tui-field-info` while it shows the hint or an error,
 *   so screen readers read it when the control gets focus. Without a hint and a shown error the
 *   control is not described by the (empty) info line. A static `aria-describedby` of the control
 *   is kept, with the field's id after it.
 * - `aria-invalid="true"` while the field shows its error (`showErrors()`); no `aria-invalid`
 *   otherwise. A static `aria-invalid` of the control is kept as it is.
 *
 * In `tui-check-group` and `tui-choice-field` the fieldset is described instead, and the options are
 * left alone. Outside a field it does nothing.
 */
@Directive({
  // A field's controls get it without an opt-in attribute.
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: "input,textarea,select,tp-select,tp-fan,tp-range",
  host: {
    "[attr.aria-describedby]": "describedBy()",
    "[attr.aria-invalid]": "invalid()"
  }
})
export class FieldDescribedControlDirective {
  /** The ids of an ID reference list, or `null` for none. */
  private static idList(...ids: (string | null)[]): string | null {
    return ids.filter(Boolean).join(" ") || null;
  }

  readonly #ownDescribedBy = inject(new HostAttributeToken("aria-describedby"), { optional: true });
  readonly #ownInvalid = inject(new HostAttributeToken("aria-invalid"), { optional: true });
  readonly #field = inject(FieldService, { optional: true });

  /** The control's own `aria-describedby`, then the field's info line while it shows something. */
  protected readonly describedBy = computed(() =>
    FieldDescribedControlDirective.idList(this.#ownDescribedBy, this.#field?.controlDescribedBy() ?? null));

  /** The control's own `aria-invalid`, else `"true"` while the field shows its error. */
  protected readonly invalid = computed(() => this.#ownInvalid ?? (this.#field?.controlInvalid() ? "true" : null));
}
