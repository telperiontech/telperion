import { HttpErrorResponse, type HttpEvent, type HttpHandlerFn, type HttpRequest } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type Observable, of, switchMap } from 'rxjs';

import { API_OPTIONS } from './api-options';
import { ApiServices } from './api-services';
import { ApiSession } from './api-session';
import { ApiUrl } from './api-url';
import { FetchRequest } from './fetch-request';

/** Sends a request whose URL is the full one */
type ApiTransport = (request: HttpRequest<unknown>, next: HttpHandlerFn) => Observable<HttpEvent<unknown>>;

/**
 * Sends `@@`/`@` requests to their service with the access token, and renews the token once when it expired.
 * Provided by `provideApi()`; `apiInterceptor` hands requests to it. It depends on no app service: the
 * `ApiAuth` and the services' factories are resolved on first use.
 */
@Injectable()
export class ApiGateway {
  readonly #services = inject(ApiServices);
  readonly #session = inject(ApiSession);
  readonly #fetch = inject(API_OPTIONS).fetch;

  /** With the session: that of the `fetch` the app was given, or the app's own */
  readonly #authenticated: ApiTransport = this.#fetch
    ? FetchRequest.with(this.#fetch)
    : (request, next) => this.#session.authorized(
      token => next(request.clone({ setHeaders: token ? { Authorization: `Bearer ${token}` } : {} })),
      ApiGateway.failure,
    );

  /**
   * Sends a request: API URLs go to their service, any other URL passes through
   */
  handle(request: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
    const target = ApiUrl.parse(request.url);

    if (!target) {
      return next(request);
    }

    const send = target.authenticated ? this.#authenticated : ApiGateway.anonymous;

    return this.#services.url(target).pipe(switchMap(url => send(request.clone({ url }), next)));
  }

  private static anonymous(this: void, request: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
    return next(request);
  }

  /** An `HttpClient` failure is already the response `ApiAuth.expired` judges */
  private static failure(error: unknown): Observable<HttpErrorResponse | null> {
    return of(error instanceof HttpErrorResponse ? error : null);
  }
}
