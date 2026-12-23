import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, linkedSignal } from "@angular/core";

import "@telperion/elements/details-set";

import type { FieldInfoUnit } from "./field-info-unit";
import { FieldService } from "./field.service";
import { FieldMessageScope } from "./messages";

/**
 * The info line under a field: its hint, or its first error while the field shows its errors. With
 * both, it stays one line: the error is open and the hint a button next to it, which swaps them
 * (`<tp-details-set>`). A new error opens the error again.
 *
 * The text for assistive technology carries the field's `describedById`, which the field's control
 * (or a group's fieldset) points at with `aria-describedby`. It holds the error and the hint, both
 * also while the line shows only one of them. The error sits in a polite live region that is always
 * present and holds nothing but the error, so a new or changed error is announced once, while the
 * hint (read through `aria-describedby` on focus) and a cleared error are not announced.
 */
@Component({
  selector: 'tui-field-info',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <span [attr.id]="field.describedById" [class.sr-only]="showsBoth()"><span aria-live="polite">{{ shownError() }}</span> {{ hint() }}</span>
    @if (showsBoth()) {
      <!-- 24px high for the buttons' target size, in the 20px of a line -->
      <tp-details-set orientation="inline" min-open-items="1" max-open-items="1" class="flex-1 min-w-0 min-h-6 -mb-1">
        <details [open]="part() === 'error'">
          <summary [class]="buttonClass" [attr.aria-label]="field.messageScope.label('error')">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3 2 20h20zM12 10v4M12 17v.01" />
            </svg>
          </summary>
          <span class="block py-1">{{ shownError() }}</span>
        </details>
        <details class="text-neutral-600" [open]="part() === 'hint'" (toggle)="part.set($any($event.target).open ? 'hint' : 'error')">
          <summary [class]="buttonClass" [attr.aria-label]="field.messageScope.label('hint')">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" />
            </svg>
          </summary>
          <span class="block py-1">{{ hint() }}</span>
        </details>
      </tp-details-set>
    }
  `,
  host: {
    "class": "text-xs flex items-center text-neutral-600",
    "[class.min-h-5]": "!field.compact()",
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
  hint = this.field.shownHint;
  showError = this.field.showErrors;
  error = computed(() => {
    const [errorName, errorValue] = this.#firstError() ?? [];

    if (!errorName) return null;

    return this.field.messageScope.message(errorName, errorValue, this.field.lengthUnit);
  });

  /** The error while the field shows it, else an empty text. */
  protected readonly shownError = computed(() => this.showError() ? this.error() ?? "" : "");

  /** Whether there is an error and a hint, of which the line shows one at a time. */
  protected readonly showsBoth = computed(() => !!this.shownError() && !!this.hint());

  /** The part that is open: the one the user opened, and the error again whenever it changes. */
  protected readonly part = linkedSignal<string, "error" | "hint">({ source: this.shownError, computation: () => "error" });

  protected readonly buttonClass = "flex size-6 items-center justify-center rounded-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-secondary";
}
