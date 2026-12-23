import type { Signal } from "@angular/core";
import type { Observable } from "rxjs";

/**
 * The text of one validation error: a text, with the error's values in braces (`'At least
 * {requiredLength} characters'`), or a function of the error's value. A text can come from a
 * translation file; a function can do more (plural forms, formatted numbers).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the value of an error is whatever its validator returns
export type FieldMessage<Value = any> = string | ((value: Value) => string);

/** The errors of Angular's own validators, with the values their messages get. */
interface BuiltInErrorMessages {
  required?: FieldMessage<true>;
  email?: FieldMessage<true>;
  minlength?: FieldMessage<{ requiredLength: number; actualLength: number }>;
  maxlength?: FieldMessage<{ requiredLength: number; actualLength: number }>;
  pattern?: FieldMessage<{ requiredPattern: string; actualValue: string }>;
  min?: FieldMessage<{ min: number; actual: number }>;
  max?: FieldMessage<{ max: number; actual: number }>;
}

/** Texts by error name, for the errors of Angular's own validators and any other. */
export interface FieldErrorMessages extends BuiltInErrorMessages {
  [error: string]: FieldMessage | undefined;
}

/** The names of the two parts of an info line that shows an error and a hint, on their buttons. */
export interface FieldInfoLabels {
  error?: string;
  hint?: string;
}

/**
 * The texts of fields: by error name, and in `choices` those of a group whose value is a list of
 * choices (`tui-check-group` with `ngModel`), where `minlength` counts choices instead of characters.
 * `labels` names the buttons that switch between the error and the hint.
 *
 * Plain data (but for messages that are functions), so it can be a translation file:
 *
 * ```json
 * {
 *   "required": "This field is required",
 *   "minlength": "At least {requiredLength} characters are required",
 *   "choices": { "minlength": "Choose at least {requiredLength}" }
 * }
 * ```
 */
export interface FieldMessages extends BuiltInErrorMessages {
  choices?: FieldErrorMessages;
  labels?: FieldInfoLabels;
  [error: string]: FieldMessage | FieldErrorMessages | FieldInfoLabels | undefined;
}

/**
 * Where messages come from: the messages, or a `Signal`, `Promise` or `Observable` of them, so they
 * can follow the app's language and load later. Until the first messages are there, and for each text
 * they lack, a field shows those of the next source around it, in the end the English defaults.
 */
export type FieldMessagesSource =
  | FieldMessages
  | Signal<FieldMessages | null | undefined>
  | Promise<FieldMessages | null | undefined>
  | Observable<FieldMessages | null | undefined>;

/** The texts of fields without any other message. */
export const DEFAULT_FIELD_MESSAGES: FieldMessages = {
  required: "This field is required",
  email: "Please enter a valid email address",
  minlength: "At least {requiredLength} characters are required",
  maxlength: "At most {requiredLength} characters are allowed",
  pattern: "Please match the requested format",
  min: "Must be at least {min}",
  max: "Must be at most {max}",
  choices: {
    required: "Choose at least one",
    minlength: "Choose at least {requiredLength}",
    maxlength: "Choose at most {requiredLength}",
  },
  labels: {
    error: "Error",
    hint: "Hint",
  },
};
