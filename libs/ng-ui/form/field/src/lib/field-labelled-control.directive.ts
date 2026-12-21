import { Directive, HostAttributeToken, inject } from "@angular/core";

import { FieldService } from "./field.service";

/**
 * Names a control projected into a `tui-field` by the field's label: `aria-labelledby` points at the
 * field's legend, which names only the group otherwise. Works for `<input>`, `<textarea>`,
 * `<select>`, `<tp-select>`, `<tp-fan>` (both forward it to their combobox) and `<tp-range>`
 * (the slider itself).
 *
 * A control named by its own static `aria-label` or `aria-labelledby` keeps that name. Outside a
 * `tui-field` (and in check fields and groups, which name their controls already) it does nothing.
 *
 * The field's description (hint or error) and invalid state come from
 * {@link FieldDescribedControlDirective}, which `FieldModule` puts on the same controls.
 */
@Directive({
  // A field's controls get it without an opt-in attribute.
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: "input,textarea,select,tp-select,tp-fan,tp-range",
  host: {
    "[attr.aria-labelledby]": "labelledBy"
  }
})
export class FieldLabelledControlDirective {
  readonly #ownLabel = inject(new HostAttributeToken("aria-label"), { optional: true });
  readonly #ownLabelledBy = inject(new HostAttributeToken("aria-labelledby"), { optional: true });
  readonly #fieldLabelId = inject(FieldService, { optional: true })?.labelId ?? null;

  /** The control's own `aria-labelledby`, else the field's label unless it has an `aria-label`. */
  protected readonly labelledBy = this.#ownLabelledBy ?? (this.#ownLabel === null ? this.#fieldLabelId : null);
}
