import { inject, InjectionToken, type Provider } from '@angular/core';
import { compact } from '@telperion/js-utils/object/compact';

import type { DescribeHttpErrorOptions } from './describe-http-error';

/**
 * The app's default options of `describeHttpError` where it is injected: in `actionSignal`'s `message`
 * and in the `describeHttpError` pipe. Set them with {@link provideHttpErrorMessages}; none by default.
 */
export const HTTP_ERROR_MESSAGES = new InjectionToken<DescribeHttpErrorOptions>('HTTP_ERROR_MESSAGES', {
  factory: () => ({}),
});

/**
 * Sets default messages for failed requests in this injector and below: the texts every
 * `actionSignal`'s `message` and every `describeHttpError` pipe start from, so the app states its
 * general sentences once.
 *
 * Their own options merge over these: `codes` and `statuses` (`messages` of `actionSignal`) entry
 * by entry, `offline`, `fallback` and `separator` in place of the defaults. A provider in a child
 * injector (a route, a component) merges over its parent's the same way.
 *
 * @example
 * ```ts
 * // app.config.ts
 * providers: [
 *   provideHttpErrorMessages({
 *     offline: 'The service could not be reached. Please try again.',
 *     fallback: 'Something went wrong. Please try again.',
 *     statuses: { 403: 'You may not do this.' },
 *   }),
 * ]
 *
 * // A page words only what is its own
 * readonly rename = actionSignal({
 *   request: (name: string, { http }) => http.patch('/api/boards/1', { name }),
 *   messages: { 409: 'The name is taken.' },
 * });
 * ```
 *
 * @param options Default messages by code and by status, the offline and fallback messages and the separator
 * @returns The provider of {@link HTTP_ERROR_MESSAGES}
 */
export function provideHttpErrorMessages(options: DescribeHttpErrorOptions): Provider {
  return {
    provide: HTTP_ERROR_MESSAGES,
    useFactory: () => mergeHttpErrorMessages(inject(HTTP_ERROR_MESSAGES, { skipSelf: true, optional: true }) ?? {}, options),
  };
}

/**
 * Options of `describeHttpError` over defaults: `codes` and `statuses` entry by entry, the other
 * options (when given) in place of the defaults'.
 *
 * @param defaults The defaults, e.g. those of {@link HTTP_ERROR_MESSAGES}
 * @param own The options that win
 * @returns The merged options
 */
export function mergeHttpErrorMessages(defaults: DescribeHttpErrorOptions, own: DescribeHttpErrorOptions): DescribeHttpErrorOptions {
  return {
    ...defaults,
    ...compact(own),
    codes: { ...defaults.codes, ...own.codes },
    statuses: { ...defaults.statuses, ...own.statuses },
  };
}
