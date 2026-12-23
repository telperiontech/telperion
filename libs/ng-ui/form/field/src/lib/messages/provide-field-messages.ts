import { inject, isSignal, type Provider } from "@angular/core";
import { of } from "rxjs";

import { FIELD_MESSAGE_SCOPE, FieldMessageScope } from "./field-message-scope";
import type { FieldMessagesSource } from "./field-messages";

/** The source itself, or what a function (called in an injection context) returns. A signal is a source, not such a function. */
function resolveSource(source: FieldMessagesSource | (() => FieldMessagesSource)): FieldMessagesSource {
  return typeof source === "function" && !isSignal(source) ? source() : source;
}

/**
 * Sets the texts of the fields' validation errors in this injector and below (the app, a route, a
 * component), in place of the English defaults. Texts it does not give stay as they are around it.
 *
 * Takes the messages, a `Signal`, `Promise` or `Observable` of them (texts that follow the app's
 * language, or are loaded), or a function that returns any of these and may `inject()`.
 *
 * @example
 * ```ts
 * // app.config.ts
 * provideFieldMessages({
 *   required: 'Bu alan zorunlu',
 *   minlength: 'En az {requiredLength} karakter',
 *   taken: ({ value }) => `${value} kullanılıyor`,
 *   choices: { required: 'En az birini seçin' },
 * })
 *
 * // From a service: an Observable that loads the texts of the current language
 * provideFieldMessages(() => inject(Translations).fieldMessages)
 * ```
 *
 * @param source The messages or where they come from; loaded once the first field below needs them
 */
export function provideFieldMessages(source: FieldMessagesSource | (() => FieldMessagesSource)): Provider {
  return {
    provide: FIELD_MESSAGE_SCOPE,
    useFactory: () => FieldMessageScope.from(
      of(resolveSource(source)),
      inject(FIELD_MESSAGE_SCOPE, { skipSelf: true, optional: true }) ?? FieldMessageScope.defaults,
    ),
  };
}
