import { HttpErrorResponse } from '@angular/common/http';
import { describeError } from '@telperion/js-utils/error/describe-error';

import { describeErrorCode, type ErrorCodeMessages } from './describe-error-code';

/**
 * Options of {@link describeHttpError}
 */
export interface DescribeHttpErrorOptions {
  /**
   * Messages by the `code` of the response body (`{ code: 'LAST_OWNER', message: '…' }`), so the
   * client words a refusal by its reason and not by the server's text. They come first; a code
   * without an entry reads as the other rules describe it.
   */
  codes?: ErrorCodeMessages;

  /**
   * Messages by HTTP status, after `codes` and before the response body: e.g.
   * `{ 404: 'This board was deleted', 409: 'The name is taken' }`
   */
  statuses?: Readonly<Partial<Record<number, string>>>;

  /**
   * Message when the server could not be reached (status `0`: offline, CORS, DNS, aborted)
   *
   * @default 'Cannot reach the server'
   */
  offline?: string;

  /**
   * Message for every error that `codes`, `statuses` and `offline` don't word, in place of what the
   * response says (its `message`, its text, or `<status> <statusText>`) and of the description of a
   * value that is not an `HttpErrorResponse`: e.g. `'Something went wrong. Please try again.'`, when
   * the server's messages are written for developers
   *
   * @default the response's or the error's own message
   */
  fallback?: string;

  /**
   * Joins the messages of a body whose `message` is a list (class-validator errors in a NestJS response)
   *
   * @default '; '
   */
  separator?: string;
}

/**
 * Turns a failed request (or any thrown value) into a message to show the user.
 *
 * For an `HttpErrorResponse`, in this order:
 * - a body `{ code }` with an entry in `codes`: that entry, a text or a function of the body (as
 *   {@link describeErrorCode} words it)
 * - a status with an entry in `statuses`: that entry
 * - status `0` (the request never got an answer): `offline`
 * - `fallback`, when given
 * - a body `{ message: string }` (the default NestJS error body): that message
 * - a body `{ message: string[] }` (NestJS validation errors): the messages joined with `separator`
 * - a plain text body: that text
 * - otherwise: `<status> <statusText>` (Angular reports an empty status text, as in HTTP/2, as `Unknown Error`)
 *
 * Any other value is `fallback`, when given, else described by js-utils `describeError` (an `Error`'s
 * message with its causes, strings as they are, …).
 *
 * @example
 * ```ts
 * import { describeHttpError } from '@telperion/ng-pack/utils';
 *
 * const [error] = await fetcher.post('/api/members', body);
 *
 * if (error) {
 *   message.set(describeHttpError(error)); // 'email must be an email; role must be one of …'
 * }
 *
 * describeHttpError(error, { offline: 'Cannot reach the admin API', separator: ', ' });
 *
 * // Known statuses get their own text, anything else a general one
 * describeHttpError(error, { statuses: { 409: 'The name is taken.' }, fallback: 'Something went wrong. Please try again.' });
 *
 * // `{ code: 'MEMBERS_LIMIT', limit: 10 }` → 'The organization has reached its limit of 10 members.'
 * describeHttpError(error, {
 *   codes: { MEMBERS_LIMIT: ({ limit }) => `The organization has reached its limit of ${limit} members.` },
 *   statuses: { 404: 'This organization no longer exists.' },
 * });
 * ```
 *
 * @param error A failed request's error, or any thrown or rejected value
 * @param options Messages by code and by status, the offline and fallback messages and the separator of message lists
 * @returns A message to show the user
 */
export function describeHttpError(error: unknown, options: DescribeHttpErrorOptions = {}): string {
  const { codes = {}, statuses = {}, offline = 'Cannot reach the server', fallback, separator = '; ' } = options;

  if (!(error instanceof HttpErrorResponse)) {
    return fallback ?? describeError(error);
  }

  const body: unknown = error.error;
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const { message } = fields;
  const fromBody = typeof message === 'string' && message !== ''
    ? message
    : Array.isArray(message) && message.length > 0
      ? message.map(String).join(separator)
      : typeof body === 'string' && body !== ''
        ? body
        : `${error.status} ${error.statusText}`;
  const fromStatus = error.status === 0 ? offline : statuses[error.status];

  return describeErrorCode(fields, codes) ?? fromStatus ?? fallback ?? fromBody;
}
