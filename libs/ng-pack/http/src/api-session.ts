import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, Injector } from '@angular/core';
import {
  catchError, defaultIfEmpty, defer, first, firstValueFrom, from, map, type Observable, type ObservableInput, of, share, switchMap, take, throwError,
} from 'rxjs';

import { API_OPTIONS, type ApiAuth, type ApiFetch } from './api-options';
import { resolveOnce } from './resolve-once';

/**
 * Sends a request with the access token
 *
 * @param token The token to send, none when `null` or `undefined`
 */
export type ApiSend<T> = (token: string | null | undefined) => Observable<T>;

/**
 * The failure of a request as the `HttpErrorResponse` that `ApiAuth.expired` judges, or nothing for a failure
 * that has no response (e.g. a network error), which never counts as an expired token
 */
export type ApiFailure = (error: unknown) => ObservableInput<HttpErrorResponse | null>;

/**
 * The session of `provideApi()`: sends authenticated requests with the access token of the app's `ApiAuth`, and
 * renews the token once when it expired, with one refresh for every request that fails meanwhile, whatever sent
 * it (`HttpClient`, the SSE client, …). Provided by `provideApi()`.
 *
 * The `ApiAuth` is injected on the first authenticated request, not before, so it may depend on services that
 * send requests while they are created.
 */
@Injectable()
export class ApiSession {
  /** A refused response on its way through {@link authorized}, which renews the token on errors only */
  private static readonly Refused = class extends Error {
    constructor(readonly response: Response) {
      super(`Status ${response.status}`);
    }
  };

  readonly #injector = inject(Injector);
  readonly #token = inject(API_OPTIONS).auth;

  /**
   * `fetch` with this session: adds the access token, and sends the request again once when it had expired. For an app
   * that shows others and keeps the token to itself, e.g. the `fetch` a shell gives its micro frontends.
   *
   * ```ts
   * const session = inject(ApiSession);
   *
   * const context = { fetch: (input, init) => session.fetch(allowed(input), init) };
   * ```
   *
   * **The token goes to whatever address it is called with.** Check the address first when it is not your own code that
   * calls it.
   *
   * It answers as `fetch` does: a refused request gives its response, also after the token could not be renewed, and
   * only a request that got no answer fails. With `provideApi({ fetch })` it is that `fetch`.
   */
  readonly fetch: ApiFetch = inject(API_OPTIONS).fetch ?? ((input, init) => this.#send(new Request(input, init)));

  /** The app's `ApiAuth`, or `null` without one */
  readonly #auth$: Observable<ApiAuth | null> = resolveOnce(() => (this.#token ? this.#injector.get(this.#token) : null));

  /** One refresh for every request that fails meanwhile: `share()` starts again once it settled */
  readonly #refresh$: Observable<string> = this.#auth$.pipe(
    switchMap(auth => auth?.refresh?.() ?? throwError(() => new Error('ApiAuth has no refresh'))),
    first(),
    share(),
  );

  /**
   * Sends with the current token; when it fails as expired, sends once more with a renewed token, or ends the
   * session when there is none. Without an `ApiAuth` it sends without a token.
   *
   * @param send Sends the request with a token
   * @param failure What a failure of `send` is for `ApiAuth.expired`
   */
  authorized<T>(send: ApiSend<T>, failure: ApiFailure): Observable<T> {
    return this.#auth$.pipe(switchMap(auth => (auth ? this.#authenticated(auth, send, failure) : send(null))));
  }

  #send(request: Request): Promise<Response> {
    return firstValueFrom(
      this.authorized(token => defer(() => fetch(ApiSession.withToken(request, token))).pipe(map(ApiSession.accepted)), ApiSession.failure).pipe(
        catchError((error: unknown) => (error instanceof ApiSession.Refused ? of(error.response) : throwError(() => error))),
      ),
    );
  }

  /** Sends with the current token; once it expired, sends again with a renewed one */
  #authenticated<T>(auth: ApiAuth, send: ApiSend<T>, failure: ApiFailure): Observable<T> {
    return ApiSession.token(auth).pipe(
      switchMap(sent => send(sent).pipe(
        catchError((error: unknown) => ApiSession.expired(auth, failure, error).pipe(
          switchMap(expired => (expired
            ? this.#renewed(auth, sent, error).pipe(
              switchMap(token => send(token).pipe(
                catchError((retryError: unknown) => ApiSession.expired(auth, failure, retryError).pipe(
                  switchMap(again => ApiSession.ended(auth, retryError, again)),
                )),
              )),
            )
            : throwError(() => error))),
        )),
      )),
    );
  }

  /**
   * A token to send again with: the current one when it changed since the request was sent (another
   * request renewed it), else a refreshed one. Ends the session when there is none; a server that could not be
   * asked leaves it as it is.
   */
  #renewed(auth: ApiAuth, sent: string | null | undefined, error: unknown): Observable<string> {
    return ApiSession.token(auth).pipe(
      switchMap(current => (current && current !== sent
        ? of(current)
        : auth.refresh
          ? this.#refresh$.pipe(catchError((refreshError: unknown) => ApiSession.ended(auth, refreshError, !ApiSession.unknown(refreshError), error)))
          : ApiSession.ended(auth, error, true))),
    );
  }

  /** A copy, so that the request can be sent again */
  private static withToken(request: Request, token: string | null | undefined): Request {
    const headers = new Headers(request.headers);

    Object.entries(token ? { Authorization: `Bearer ${token}` } : {}).forEach(([name, value]) => headers.set(name, value));

    return new Request(request.clone(), { headers });
  }

  private static accepted(this: void, response: Response): Response {
    if (!response.ok) {
      throw new ApiSession.Refused(response);
    }

    return response;
  }

  /** A refusal as `ApiAuth.expired` reads it, with its body; the caller still gets the response with the body unread */
  private static failure(this: void, error: unknown): Observable<HttpErrorResponse | null> {
    return error instanceof ApiSession.Refused
      ? defer(() => error.response.clone().text()).pipe(
        catchError(() => of('')),
        map(text => new HttpErrorResponse({
          error: ApiSession.body(text),
          headers: new HttpHeaders(Object.fromEntries(error.response.headers)),
          status: error.response.status,
          statusText: error.response.statusText,
          url: error.response.url || undefined,
        })),
      )
      : of(null);
  }

  /** A body as `HttpClient` gives it in an error: JSON, else the text */
  private static body(text: string): unknown {
    try {
      return JSON.parse(text);
    } catch {
      return text || null;
    }
  }

  /**
   * The current token of `auth`, read on subscription: a synchronous one at once, an asynchronous one as its
   * first value, `null` when it completes without one. Fails when the token fails.
   */
  private static token(auth: ApiAuth): Observable<string | null | undefined> {
    return defer(() => {
      const token = auth.token();

      return typeof token === 'string' || token == null
        ? of(token)
        : from(token).pipe(take(1), defaultIfEmpty(null));
    });
  }

  /** Whether a failure means the access token is no longer valid: `ApiAuth.expired`, status 401 by default */
  private static expired(auth: ApiAuth, failure: ApiFailure, error: unknown): Observable<boolean> {
    return from(failure(error)).pipe(
      map(response => !!response && (auth.expired ? auth.expired(response) : response.status === 401)),
    );
  }

  /** Whether a refresh failed without an answer about the session: no connection, a timeout, a limit or a failing server */
  private static unknown(error: unknown): boolean {
    return error instanceof HttpErrorResponse && ([0, 408, 429].includes(error.status) || error.status >= 500);
  }

  /**
   * Fails with `error`, ending the session first when `ends`
   *
   * @param reason What `end` receives
   * @param error What the request fails with, `reason` by default
   */
  private static ended(auth: ApiAuth, reason: unknown, ends: boolean, error: unknown = reason): Observable<never> {
    return defer(() => {
      if (ends) {
        auth.end?.(reason);
      }

      return throwError(() => error);
    });
  }
}
