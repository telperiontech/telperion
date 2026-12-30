import { HttpErrorResponse, type HttpHeaders } from '@angular/common/http';

/** What an entry of {@link httpErrors} sees of a failed request */
export interface HttpErrorDetails {
  /** The status; `0` when the request never got an answer */
  readonly status: number;
  /** The `code` of the body, `null` when it names none */
  readonly code: string | null;
  /** The body when it is an object, else an empty one */
  readonly body: Readonly<Record<string, unknown>>;
  /** The headers of the answer, e.g. `retry-after` */
  readonly headers: HttpHeaders;
  /**
   * What the server says: the `message` of the body (a list of them, as NestJS gives for a validation, joined with
   * `; `), or a plain text body. `null` when it says nothing
   */
  readonly serverMessage: string | null;
  /** The error itself */
  readonly error: HttpErrorResponse;
}

/**
 * What {@link httpErrors} says about a failed request: a text, or a function of its details. `null` goes on to the next
 * entry that fits, then to the next rule.
 */
export type HttpErrorWords = string | ((details: HttpErrorDetails) => string | null | undefined);

/** Entries of {@link httpErrors}: by status, by the `code` of the body, and `offline` */
export interface HttpErrorEntries {
  /** No answer came (status `0`): offline, DNS, CORS */
  readonly offline?: HttpErrorWords;
  readonly [statusOrCode: string | number]: HttpErrorWords | undefined;
}

/**
 * A rule for failed requests of `HttpClient` (and of the fetcher built on it), for the `errors` of `actionSignal`,
 * `provideErrorMessages` and `errorDescriber`. It words an `HttpErrorResponse` by the `code` its body names, then by its
 * status, and leaves every other error to the next rule.
 *
 * @example
 * ```ts
 * readonly invite = actionSignal({
 *   request: (body: InviteRequest, { http }) => http.post<Invitation>('/api/invitations', body),
 *   errors: httpErrors({
 *     409: 'This person is a member already.',
 *     422: ({ serverMessage }) => serverMessage,
 *     429: ({ headers }) => `Try again in ${headers.get('retry-after')} seconds.`,
 *     // { code: 'MEMBERS_LIMIT', limit: 10 }
 *     MEMBERS_LIMIT: ({ body }) => `At most ${body['limit']} members.`,
 *     offline: 'The service could not be reached.',
 *   }),
 * });
 * ```
 *
 * @param entries What to say, by status, by code and for `offline`
 */
export function httpErrors(entries: HttpErrorEntries): (error: unknown) => string | null {
  return error => {
    const details = httpErrorDetails(error);

    if (!details) return null;

    const { status, code } = details;
    const keys = [code, status === 0 ? 'offline' : status].filter(key => key !== null);

    // Own entries only: a code such as `toString` must not reach the prototype's functions
    return keys.filter(key => Object.hasOwn(entries, key)).map(key => entries[key]).reduce<string | null>(
      (said, words) => said ?? (typeof words === 'function' ? words(details) : words) ?? null,
      null,
    );
  };
}

/** What a failed request says by itself: the server's message, else that nothing answered, else its status. Internal. */
export function httpErrorMessage(error: unknown): string | null {
  const details = httpErrorDetails(error);

  return details && (details.serverMessage ?? (details.status === 0 ? 'Cannot reach the server' : `${details.status} ${details.error.statusText}`));
}

function httpErrorDetails(error: unknown): HttpErrorDetails | null {
  if (!(error instanceof HttpErrorResponse)) return null;

  const { status, headers } = error;
  const body = (typeof error.error === 'object' && error.error !== null ? error.error : {}) as Record<string, unknown>;
  const said = typeof error.error === 'string' ? error.error : [body['message']].flat().filter(isSaid).join('; ');

  return { status, headers, body, error, code: typeof body['code'] === 'string' ? body['code'] : null, serverMessage: said || null };
}

function isSaid(message: unknown): boolean {
  return message !== undefined && message !== null && message !== '';
}
