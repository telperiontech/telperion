import { HttpErrorResponse } from '@angular/common/http';
import { describeError } from '@telperion/js-utils/error/describe-error';

/**
 * The body of an error response that names its reason in `code`, with the details the server sent
 * next to it: e.g. `{ code: 'MEMBERS_LIMIT', message: '…', limit: 10 }`
 */
export interface ErrorCodeBody {
  readonly code: string;
  readonly [detail: string]: unknown;
}

/**
 * The message of an error code: a text, or a function that words it from the body's details
 */
export type ErrorCodeMessage = string | ((body: ErrorCodeBody) => string);

/**
 * Messages by the `code` of an error response's body
 *
 * @example
 * ```ts
 * const CODES: ErrorCodeMessages = {
 *   LAST_OWNER: 'An organization needs at least one owner.',
 *   MEMBERS_LIMIT: ({ limit }) => `The organization has reached its limit of ${limit} members.`,
 * };
 * ```
 */
export type ErrorCodeMessages = Readonly<Record<string, ErrorCodeMessage>>;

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
 * - a body `{ code }` with an entry in `codes`: that entry, a text or a function of the body
 * - a status with an entry in `statuses`: that entry
 * - a body `{ message: string }` (the default NestJS error body): that message
 * - a body `{ message: string[] }` (NestJS validation errors): the messages joined with `separator`
 * - a plain text body: that text
 * - status `0` (the request never got an answer): `offline`
 * - otherwise: `<status> <statusText>` (Angular reports an empty status text, as in HTTP/2, as `Unknown Error`)
 *
 * Any other value is described by js-utils `describeError` (an `Error`'s message with its causes,
 * strings as they are, …).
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
 * // `{ code: 'MEMBERS_LIMIT', limit: 10 }` → 'The organization has reached its limit of 10 members.'
 * describeHttpError(error, {
 *   codes: { MEMBERS_LIMIT: ({ limit }) => `The organization has reached its limit of ${limit} members.` },
 *   statuses: { 404: 'This organization no longer exists.' },
 * });
 * ```
 *
 * @param error A failed request's error, or any thrown or rejected value
 * @param options Messages by code and by status, the offline message and the separator of message lists
 * @returns A message to show the user
 */
export function describeHttpError(error: unknown, options: DescribeHttpErrorOptions = {}): string {
  const { codes = {}, statuses = {}, offline = 'Cannot reach the server', separator = '; ' } = options;

  if (!(error instanceof HttpErrorResponse)) {
    return describeError(error);
  }

  const body: unknown = error.error;
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const { code, message } = fields;
  const fromBody = typeof message === 'string' && message !== ''
    ? message
    : Array.isArray(message) && message.length > 0
      ? message.map(String).join(separator)
      : typeof body === 'string' && body !== ''
        ? body
        : error.status === 0
          ? offline
          : `${error.status} ${error.statusText}`;
  // Own entries only: a code such as `toString` must not reach the prototype's functions
  const coded = typeof code === 'string' && Object.hasOwn(codes, code) ? codes[code] : undefined;

  return wordCode(coded, fields as ErrorCodeBody) ?? statuses[error.status] ?? fromBody;
}

/**
 * The text of an error code's message: a text as it is, a function applied to the body, nothing
 * for a code without one
 */
function wordCode(message: ErrorCodeMessage | undefined, body: ErrorCodeBody): string | undefined {
  return typeof message === 'function' ? message(body) : message;
}
