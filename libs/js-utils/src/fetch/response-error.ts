/**
 * An answer that was not the expected one: another status, or a body that is not JSON. Thrown by {@link jsonOf}.
 *
 * The message names the status and the address without its query, which may hold what a log should not. The answer's
 * body is not in it either: read {@link body}.
 */
export class ResponseError extends Error {
  override readonly name = 'ResponseError';

  /** The status of the answer */
  readonly status: number;

  /** The address that answered, with its query, after redirects; `''` for a `Response` made by hand */
  readonly url: string;

  /** The body: parsed when it is JSON, `null` when it is empty, else its text */
  readonly body: unknown;

  /**
   * @param response The answer
   * @param body Its body, already read
   * @param options The error that made the answer unusable, if there is one
   */
  constructor({ status, url }: Pick<Response, 'status' | 'url'>, body: unknown, options?: ErrorOptions) {
    super(`Unexpected answer ${[status, ...[url.split(/[?#]/)[0]].filter(Boolean)].join(' from ')}${options?.cause === undefined ? '' : ': not JSON'}`, options);
    this.status = status;
    this.url = url;
    this.body = body;
  }
}
