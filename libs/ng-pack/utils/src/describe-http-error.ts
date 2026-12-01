import { HttpErrorResponse } from '@angular/common/http';
import { describeError } from '@telperion/js-utils/error/describe-error';

/**
 * Options of {@link describeHttpError}
 */
export interface DescribeHttpErrorOptions {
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
 * ```
 *
 * @param error A failed request's error, or any thrown or rejected value
 * @param options The offline message and the separator of message lists
 * @returns A message to show the user
 */
export function describeHttpError(error: unknown, options: DescribeHttpErrorOptions = {}): string {
  const { offline = 'Cannot reach the server', separator = '; ' } = options;

  if (!(error instanceof HttpErrorResponse)) {
    return describeError(error);
  }

  const body: unknown = error.error;
  const message = typeof body === 'object' && body !== null ? (body as { message?: unknown }).message : undefined;

  return typeof message === 'string' && message !== ''
    ? message
    : Array.isArray(message) && message.length > 0
      ? message.map(String).join(separator)
      : typeof body === 'string' && body !== ''
        ? body
        : error.status === 0
          ? offline
          : `${error.status} ${error.statusText}`;
}
