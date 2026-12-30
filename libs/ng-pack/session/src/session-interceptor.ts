import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import type { FacetSources, Session } from '@telperion/app-kit/session';
import { type ReadRefusal, readUnauthorized, sessionAnswer } from '@telperion/app-kit/session/http';

/** Options of {@link sessionInterceptor} */
export interface SessionInterceptorOptions<Data, Name extends string> {
  /** The access token in the data, sent as `Authorization: Bearer <token>`. Leave it out when a cookie carries it */
  token?: (data: Data) => string;

  /**
   * What a failed answer says about the session: `'session'`, a facet's name, or `undefined`
   *
   * @default status 401 is `'session'`
   */
  readRefusal?: ReadRefusal<Name>;
}

/**
 * Sends the requests of `HttpClient` with a session: adds the access token, renews the session and sends the request
 * once more when the server does not accept it, and tells the session which facet is missing. Without a session the
 * request goes out as it is.
 *
 * `sessionOf` picks the session of each request, or none. Pick by address, so that the token goes to your own API
 * only, and leave out the request that renews the session. It is called in an injection context.
 *
 * ```ts
 * provideHttpClient(withInterceptors([
 *   sessionInterceptor(request => (request.url.startsWith('/api/') ? session : null), {
 *     token: grant => grant.accessToken,
 *     readRefusal: ({ status, code }) => (code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined),
 *   }),
 * ]));
 * ```
 */
export function sessionInterceptor<Data, Facets extends FacetSources<never> = Record<never, never>>(
  sessionOf: (request: HttpRequest<unknown>) => Session<Data, Facets> | null | undefined,
  { token, readRefusal = readUnauthorized }: SessionInterceptorOptions<Data, keyof Facets & string> = {},
): HttpInterceptorFn {
  const refused = (error: unknown) => (error instanceof HttpErrorResponse ? readRefusal(sessionAnswer(error.status, error.error)) : undefined);

  return (request, next) => sessionOf(request)?.run(
    data => next(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token(data)}` } }) : request),
    { refused, otherwise: () => next(request) },
  ) ?? next(request);
}
