import { Component, computed, inject } from "@angular/core";

import type { FieldInfoUnit } from "./field-info-unit";
import { FieldService } from "./field.service";
import { FieldMessageScope } from "./messages";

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
    "class": "text-xs flex items-center text-neutral-600",
    "[class.min-h-5]": "!field.compact()",
    "[attr.id]": "field.describedById",
    "[class.!text-danger-600]": "showError()",
  }
})
export class FieldInfoComponent {
  /**
   * The English default message of one validation error; what a field shows also follows its
   * `messages` and `provideFieldMessages`. `unit` words length errors: characters of a text, or the
   * choices checked in a group (`tui-check-group` with `ngModel`).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static errorMessageMapper(errorName: string, errorValue: any, unit: FieldInfoUnit = 'characters'): string {
    return FieldMessageScope.defaults.message(errorName, errorValue, unit);
  }

  field = inject(FieldService);

  #firstError = computed(() => Object.entries(this.field.errors() ?? {})[0] ?? null);
  hint = this.field.hint;
  showError = this.field.showErrors;
  error = computed(() => {
    const [errorName, errorValue] = this.#firstError() ?? [];

    if (!errorName) return null;

    return this.field.messageScope.message(errorName, errorValue, this.field.lengthUnit);
  });
}
