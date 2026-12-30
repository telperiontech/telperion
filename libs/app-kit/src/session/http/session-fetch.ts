import { firstValueFrom } from 'rxjs';

import type { FacetSources, Session } from '../session.types';
import { type ReadRefusal, readUnauthorized, sessionAnswer } from './session-answer';

/** Options of {@link sessionFetch} */
export interface SessionFetchOptions<Data, Name extends string> {
  /** The access token in the data, sent as `Authorization: Bearer <token>`. Leave it out when a cookie carries it */
  token?: (data: Data) => string;

  /**
   * What a failed answer says about the session
   *
   * @default status 401 is `'session'`
   */
  readRefusal?: ReadRefusal<Name>;

  /**
   * Sends a request
   *
   * @default the global `fetch`
   */
  fetch?: (request: Request) => Promise<Response>;
}

/** An answer that is about the session, on its way through `session.run()` as an error */
class Refusal {
  constructor(readonly response: Response, readonly name: string) {}
}

/**
 * `fetch` with a session: it adds the access token, renews the session and sends the request once more when the server
 * does not accept it, and tells the session which facet is missing. Without a session the request goes out without a
 * token.
 *
 * It resolves with the last answer, whatever its status, and rejects as `fetch` does, and when the session cannot be
 * renewed now. It sends the token with every request: use it for your own API only.
 *
 * ```ts
 * const api = sessionFetch(session, {
 *   token: grant => grant.accessToken,
 *   readRefusal: ({ status, code }) => (code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined),
 * });
 *
 * const response = await api('/api/members');
 * ```
 */
export function sessionFetch<Data, Facets extends FacetSources<never> = Record<never, never>>(
  session: Pick<Session<Data, Facets>, 'run'>,
  {
    token,
    readRefusal = readUnauthorized,
    fetch: send = request => fetch(request),
  }: SessionFetchOptions<Data, keyof Facets & string> = {},
): (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> {
  const authorized = (request: Request, bearer: string | undefined) => {
    const headers = new Headers(request.headers);

    if (bearer !== undefined) headers.set('Authorization', `Bearer ${bearer}`);

    // A body can be sent once, and the request may have to go out again
    return new Request(request.clone(), { headers });
  };
  const checked = async (response: Response) => {
    const body: unknown = response.ok ? undefined : await response.clone().json().catch(() => undefined);
    const name = response.ok ? undefined : readRefusal(sessionAnswer(response.status, body));

    if (name !== undefined) throw new Refusal(response, name);

    return response;
  };

  return async (input, init) => {
    const request = new Request(input, init);
    const answer$ = session.run(async data => checked(await send(authorized(request, token?.(data)))), {
      refused: error => (error instanceof Refusal ? (error.name as keyof Facets & string) : undefined),
      otherwise: () => send(request),
    });

    return firstValueFrom(answer$).catch((error: unknown) => {
      if (error instanceof Refusal) return error.response;

      throw error;
    });
  };
}
