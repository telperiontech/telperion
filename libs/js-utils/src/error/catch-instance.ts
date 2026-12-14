/**
 * #### Catch Instance
 *
 * Makes a handler for `Promise#catch` that turns the errors of one class into a value and lets every other
 * error pass: an instance of `errorClass` (or of a subclass) goes to `handle`, whose answer the promise
 * resolves with; anything else is thrown again as it is, so the promise still rejects with it.
 *
 * For code that goes on after an error it expects (a refusal to log, a missing record to answer with a
 * default) and must not swallow the ones it does not.
 *
 * The handler throws what it does not handle, so it also fits RxJS's `catchError` (with a `handle` that
 * returns an observable or a promise) and a `catch` block.
 *
 * #### Example
 * ```typescript
 * import { catchInstance } from "@telperion/js-utils/error";
 *
 * class NotFoundError extends Error {}
 *
 * // `null` for a missing user; a network error still rejects
 * const user = await loadUser(id).catch(catchInstance(NotFoundError, () => null));
 *
 * // The instance is typed: `message` is the NotFoundError's
 * const names = await loadNames().catch(catchInstance(NotFoundError, ({ message }) => (console.warn(message), [])));
 *
 * // Chain handlers to treat several classes
 * await save()
 *   .catch(catchInstance(ConflictError, () => 'taken'))
 *   .catch(catchInstance(NotFoundError, () => 'gone'));
 * ```
 *
 * @template E Type of the instances of `errorClass`
 * @template T Type of what `handle` returns
 * @param errorClass The class of the errors to handle (abstract classes and classes with a private constructor too)
 * @param handle Turns a caught instance into the value to go on with
 * @returns A handler for `Promise#catch` that returns `handle`'s answer or throws the error it was given
 */
export function catchInstance<E, T>(errorClass: abstract new (...args: never[]) => E, handle: (error: E) => T): (error: unknown) => T {
  return error => {
    if (!(error instanceof errorClass)) {
      throw error;
    }

    return handle(error);
  };
}
