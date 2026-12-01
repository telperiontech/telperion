import { HttpErrorResponse, type HttpEvent, type HttpHandlerFn, type HttpRequest } from '@angular/common/http';
import { computed, inject, Injectable, Injector, isSignal } from '@angular/core';
import { map as objectMap } from '@telperion/js-utils/object/map';
import { toObservable } from '@telperion/ng-pack/utils';
import { catchError, defer, first, Observable, of, share, switchMap, throwError } from 'rxjs';

import { API_OPTIONS, type ApiAuth, type ApiBaseUrl } from './api-options';
import { ApiUrl } from './api-url';

/**
 * Sends `@@`/`@` requests to their service with the access token, and renews the token once when it expired.
 * Provided by `provideApi()`; `apiInterceptor` hands requests to it.
 */
@Injectable()
export class ApiGateway {
  readonly #injector = inject(Injector);
  readonly #options = inject(API_OPTIONS);
  /**
   * The session, resolved on first use: a session that sends requests while it is constructed (e.g.
   * refreshing its token) would otherwise need the gateway that is still being created
   */
  readonly #auth = computed((): ApiAuth | null => (this.#options.auth ? this.#injector.get(this.#options.auth) : null));

  /** Base URLs by service; factories run once, here in the injection context */
  readonly #baseUrls: Readonly<Record<string, ApiBaseUrl>> = objectMap(
    this.#options.services,
    service => (typeof service === 'function' && !isSignal(service) ? service() : service),
  );

  /** One refresh for every request that fails meanwhile: `share()` starts again once it settled */
  readonly #refresh$: Observable<string> = defer(() => this.#auth()?.refresh?.() ?? throwError(() => new Error('ApiAuth has no refresh'))).pipe(
    first(),
    share(),
  );

  /**
   * Sends a request: API URLs go to their service, any other URL passes through
   */
  handle(request: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
    const target = ApiUrl.parse(request.url);

    if (!target) {
      return next(request);
    }

    return this.#baseUrl(target.service).pipe(
      switchMap(baseUrl => {
        const send = (token: string | null | undefined) => next(request.clone({
          url: target.on(baseUrl),
          setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
        }));
        const auth = target.authenticated ? this.#auth() : null;

        return auth ? this.#authenticated(auth, send) : send(null);
      }),
    );
  }

  /** The first value of a service's base URL */
  #baseUrl(service: string): Observable<string> {
    const baseUrl = this.#baseUrls[service];

    return baseUrl === undefined
      ? throwError(() => new Error(`Unknown API service '${service}'; add it to provideApi({ services })`))
      : toObservable(baseUrl, this.#injector).pipe(first());
  }

  /** Sends with the current token; once it expired, sends again with a renewed one */
  #authenticated(auth: ApiAuth, send: (token: string | null | undefined) => Observable<HttpEvent<unknown>>): Observable<HttpEvent<unknown>> {
    const sent = auth.token();

    return send(sent).pipe(
      catchError((error: unknown) => (ApiGateway.expired(auth, error)
        ? this.#renewed(auth, sent, error).pipe(
          switchMap(token => send(token).pipe(
            catchError((retryError: unknown) => ApiGateway.ended(auth, retryError, ApiGateway.expired(auth, retryError))),
          )),
        )
        : throwError(() => error))),
    );
  }

  /**
   * A token to send again with: the current one when it changed since the request was sent (another
   * request renewed it), else a refreshed one. Ends the session when there is none.
   */
  #renewed(auth: ApiAuth, sent: string | null | undefined, error: unknown): Observable<string> {
    const current = auth.token();

    return current && current !== sent
      ? of(current)
      : auth.refresh
        ? this.#refresh$.pipe(catchError((refreshError: unknown) => ApiGateway.ended(auth, refreshError, true, error)))
        : ApiGateway.ended(auth, error, true);
  }

  /** Whether a failure means the access token is no longer valid */
  private static expired(auth: ApiAuth, error: unknown): boolean {
    return error instanceof HttpErrorResponse && (auth.expired ? auth.expired(error) : error.status === 401);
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
