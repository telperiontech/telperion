/**
 * Words the errors it knows for the user, and answers `null` (or `undefined`) for every other one, so the next rule is
 * asked. Any function with this shape is a rule: `error => (error instanceof RangeError ? 'Pick a smaller number.' : null)`.
 */
export type ErrorRule = (error: unknown) => string | null | undefined;

/**
 * What a rule says about an error it knows: a text, or a function of the error. A function may still answer `null`, and
 * the next rule is asked.
 */
export type ErrorWords<E> = string | ((error: E) => string | null | undefined);

/**
 * #### Error Rules
 *
 * Makes one rule of several: they are asked in order, and the first answer counts. It is a rule itself, so rules can
 * be grouped, shared and put into other lists.
 *
 * Unlike {@link describeError}, which describes any error for a log, rules hold what the app says to its user.
 *
 * #### Example
 * ```typescript
 * import { errorNamed, errorOf, errorRules } from "@telperion/js-utils/error";
 *
 * const word = errorRules([
 *   errorOf(TransferError, ({ reason }) => TRANSFER_TEXTS[reason]),
 *   errorNamed({ NotAllowedError: 'Allow access to the camera first.' }),
 * ]);
 *
 * try {
 *   await call.start();
 * } catch (error) {
 *   show(word(error) ?? 'The call could not start.');
 * }
 * ```
 *
 * @param rules The rules in the order they are asked; one alone needs no list
 * @returns A rule that answers with the first answer, `null` when no rule knows the error
 */
export function errorRules(rules: ErrorRule | readonly ErrorRule[]): (error: unknown) => string | null {
  const list = [rules].flat() as readonly ErrorRule[];

  return error => list.reduce<string | null>((words, rule) => words ?? rule(error) ?? null, null);
}

/**
 * #### Error Of
 *
 * A rule for the errors of one class and its subclasses.
 *
 * #### Example
 * ```typescript
 * import { errorOf } from "@telperion/js-utils/error";
 *
 * errorOf(QuotaError, 'Your storage is full.');
 * // The instance is typed; a reason without a text goes on to the next rule
 * errorOf(TransferError, ({ reason }) => TRANSFER_TEXTS[reason]);
 * ```
 *
 * @template E Type of the instances of `errorClass`
 * @param errorClass The class of the errors (abstract classes and classes with a private constructor too)
 * @param words What to say: a text, or a function of the error
 */
export function errorOf<E>(errorClass: abstract new (...args: never[]) => E, words: ErrorWords<E>): (error: unknown) => string | null {
  return error => (error instanceof errorClass ? wordsFor(words, error) : null);
}

/**
 * #### Error Named
 *
 * A rule by the `name` of an error, for errors without a class of their own: those of the browser (`NotAllowedError`
 * for a refused camera, `QuotaExceededError`, `AbortError`), and those that lost their class on the way from a worker,
 * another window or another copy of a library.
 *
 * #### Example
 * ```typescript
 * import { errorNamed } from "@telperion/js-utils/error";
 *
 * errorNamed({
 *   NotAllowedError: 'Allow access to the camera first.',
 *   NotFoundError: 'No camera is connected.',
 *   OverconstrainedError: ({ message }) => `The camera cannot do this: ${message}`,
 * });
 * ```
 *
 * @param words What to say by name: a text, or a function of the error
 */
export function errorNamed(words: Readonly<Record<string, ErrorWords<Error>>>): (error: unknown) => string | null {
  return error => {
    const name = (error as { name?: unknown } | null | undefined)?.name;

    // Own entries only: an error named `toString` must not reach the prototype's functions
    return typeof name === 'string' && Object.hasOwn(words, name) ? wordsFor(words[name], error as Error) : null;
  };
}

function wordsFor<E>(words: ErrorWords<E>, error: E): string | null {
  return (typeof words === 'function' ? words(error) : words) ?? null;
}
