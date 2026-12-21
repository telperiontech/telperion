import { Component, computed, inject } from "@angular/core";

import type { FieldInfoUnit } from "./base-field.component";
import { FieldService } from "./field.service";

/**
 * The info line under a field: its hint, or its first error while the field shows its errors.
 *
 * Its host carries the field's `describedById`, which the field's control (or a group's
 * fieldset) points at with `aria-describedby`. The error text sits in a polite live region that is
 * always present and holds nothing but the error, so a new or changed error is announced once, while
 * the hint (read through `aria-describedby` on focus) and a cleared error are not announced.
 */
@Component({
  selector: 'tui-field-info',
  template: `
    <span aria-live="polite">{{ showError() ? error() : "" }}</span>{{ showError() ? "" : hint() }}
  `,
  host: {
    "class": "text-xs flex items-center h-5 text-(color:--color-neutral-600,var(--color-neutral))",
    "[attr.id]": "field.describedById",
    "[class.!text-(color:--color-danger-600,var(--color-danger))]": "showError()",
  }
})
export class FieldInfoComponent {
  /**
   * The message of one validation error. `unit` words length errors: characters of a text, or the
   * choices checked in a group (`tui-check-group` with `ngModel`).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static errorMessageMapper(errorName: string, errorValue: any, unit: FieldInfoUnit = 'characters'): string {
    switch (errorName) {
      case "required":
        return unit === 'choices' ? "Choose at least one" : "This field is required";
      case "email":
        return "Please enter a valid email address";
      case "minlength":
        return unit === 'choices'
          ? `Choose at least ${errorValue['requiredLength']}`
          : `At least ${errorValue['requiredLength']} characters are required`;
      case "maxlength":
        return unit === 'choices'
          ? `Choose at most ${errorValue['requiredLength']}`
          : `At most ${errorValue['requiredLength']} characters are allowed`;
      case "pattern":
        return "Please match the requested format";
      case "min":
        return `Must be at least ${errorValue['min']}`;
      case "max":
        return `Must be at most ${errorValue['max']}`;
      default:
        return `${errorName}: ${JSON.stringify(errorValue)}`;
    }
  }

  field = inject(FieldService);

  #firstError = computed(() => Object.entries(this.field.errors() ?? {})[0] ?? null);
  hint = this.field.hint;
  showError = this.field.showErrors;
  error = computed(() => {
    const [errorName, errorValue] = this.#firstError() ?? [];

    if (!errorName) return null;

    return FieldInfoComponent.errorMessageMapper(errorName, errorValue, this.field.lengthUnit);
  });
}
