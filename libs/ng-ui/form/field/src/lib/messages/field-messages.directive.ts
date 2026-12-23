import { Directive, inject, input } from "@angular/core";
import { toObservable } from "@angular/core/rxjs-interop";

import { FIELD_MESSAGE_SCOPE, FieldMessageScope } from "./field-message-scope";
import type { FieldMessagesSource } from "./field-messages";

/**
 * Sets the texts of the validation errors of every field inside an element, e.g. a form: the
 * template's `provideFieldMessages`. Texts it does not give stay as they are around it. For a single
 * field, use the field's `[messages]`.
 *
 * ```html
 * <form [tuiFieldMessages]="{ required: 'Needed for the invoice' }">…</form>
 * ```
 */
@Directive({
  selector: "[tuiFieldMessages]",
  exportAs: "tuiFieldMessages",
  providers: [{ provide: FIELD_MESSAGE_SCOPE, useFactory: () => inject(FieldMessagesDirective, { self: true }).scope }],
})
export class FieldMessagesDirective {
  /** The messages, or a `Signal`, `Promise` or `Observable` of them. */
  readonly messages = input<FieldMessagesSource | null | undefined>(null, { alias: "tuiFieldMessages" });

  /** The messages of the fields inside. */
  readonly scope = FieldMessageScope.from(toObservable(this.messages), inject(FIELD_MESSAGE_SCOPE, { skipSelf: true }));
}
