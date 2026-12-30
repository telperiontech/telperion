import { inject, InjectionToken, Injector, type Provider } from '@angular/core';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { type ErrorRule, errorRules } from '@telperion/js-utils/error/error-rule';

import { httpErrorMessage } from './http-errors';

/** How errors are worded for the user: in `actionSignal`, {@link provideErrorMessages} and {@link errorDescriber} */
export interface ErrorMessageOptions {
  /**
   * The rules for the errors that are known, asked in order: `httpErrors({ 409: 'The name is taken.' })`, `errorOf`,
   * `errorNamed`, or any function that answers `null` for an error it does not know
   */
  errors?: ErrorRule | readonly ErrorRule[];

  /** What to say about every error no rule knows, in place of the error's own message */
  fallback?: string;
}

/** What the app says about errors, from this injector up */
interface ErrorMessages {
  readonly errors: readonly ErrorRule[];
  readonly fallback?: string;
}

const ERROR_MESSAGES = new InjectionToken<ErrorMessages>('ERROR_MESSAGES', { factory: () => ({ errors: [] }) });

/**
 * Says once for the app what every `actionSignal`, every `describeError` pipe and every {@link errorDescriber} in this
 * injector and below says about errors their own rules do not know.
 *
 * A provider in a child injector (a route, a component) adds to its parent's: its rules are asked first, and its
 * `fallback` takes the place of the parent's.
 *
 * @example
 * ```ts
 * // app.config.ts
 * providers: [
 *   provideErrorMessages({
 *     errors: httpErrors({ 403: 'You may not do this.', offline: 'The service could not be reached. Please try again.' }),
 *     fallback: 'Something went wrong. Please try again.',
 *   }),
 * ]
 *
 * // A page words only what is its own
 * readonly rename = actionSignal({
 *   request: (name: string, { http }) => http.patch('/api/boards/1', { name }),
 *   errors: httpErrors({ 409: 'The name is taken.' }),
 * });
 * ```
 *
 * @param options The rules and the fallback of the app
 */
export function provideErrorMessages({ errors = [], fallback }: ErrorMessageOptions): Provider {
  return {
    provide: ERROR_MESSAGES,
    useFactory: (): ErrorMessages => {
      const parent = inject(ERROR_MESSAGES, { skipSelf: true, optional: true });

      return { errors: [errorRules(errors), ...(parent?.errors ?? [])], fallback: fallback ?? parent?.fallback };
    },
  };
}

/**
 * Makes the function that words an error for the user, as `actionSignal` does for its `message`. It asks, in order:
 *
 * 1. the `errors` given here
 * 2. the `errors` of {@link provideErrorMessages}
 * 3. the `fallback` given here
 * 4. the `fallback` of {@link provideErrorMessages}
 * 5. the error itself: what the server said for a failed request, else the error's own message
 *
 * So a general sentence of one place never hides what the app says about a known error.
 *
 * @example
 * ```ts
 * readonly #describe = errorDescriber({ errors: httpErrors({ 404: 'This board was deleted.' }) });
 *
 * const [error, board] = await this.#fetcher.get<Board>('/api/boards/1');
 *
 * if (error) this.notices.add({ kind: 'error', text: this.#describe(error) });
 * ```
 *
 * @param options The rules and the fallback of this place
 * @param injector Needed outside an injection context
 * @returns A function that words any thrown value
 */
export function errorDescriber({ errors = [], fallback }: ErrorMessageOptions = {}, injector: Injector = inject(Injector)): (error: unknown) => string {
  // No defaults in an injector without root
  const app = injector.get(ERROR_MESSAGES, { errors: [] });
  const known = errorRules([errorRules(errors), ...app.errors, () => fallback, () => app.fallback, httpErrorMessage]);

  return error => known(error) ?? describeError(error);
}
