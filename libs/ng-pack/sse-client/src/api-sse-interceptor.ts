import { HttpErrorResponse, HttpHeaders } from "@angular/common/http";
import { inject } from "@angular/core";
import { ApiServices, ApiSession, ApiUrl } from "@telperion/ng-pack/http";
import { type SseConnectionMessage, type SseNextFn, type SseRequest, SseResponseError } from "@telperion/sse";
import { catchError, defer, map, type Observable, of, switchMap } from "rxjs";

import type { SseInterceptor } from "./interceptor";

/**
 * Sends `@@`/`@` event streams to the services of `provideApi()`, with the access token on `@@` ones, and renews
 * the token once when a connection is refused as expired. Added by `withApiServices()`.
 */
export class ApiSseInterceptor implements SseInterceptor {
  readonly #services = inject(ApiServices, { optional: true }) ?? ApiSseInterceptor.#missing();
  readonly #session = inject(ApiSession);

  sseIntercept(request: SseRequest, next: SseNextFn): Observable<SseConnectionMessage> {
    const target = ApiUrl.parse(request.url);

    if (!target) {
      return next(request);
    }

    return this.#services.url(target).pipe(
      switchMap(url => {
        const send = (token: string | null | undefined) => next({
          ...request,
          url,
          init: token
            ? { ...request.init, headers: { ...Object.fromEntries(new Headers(request.init.headers)), authorization: `Bearer ${token}` } }
            : request.init,
        });

        return target.authenticated ? this.#session.authorized(send, ApiSseInterceptor.#failure) : send(null);
      }),
    );
  }

  /** A refused connection as the `HttpErrorResponse` that `ApiAuth.expired` judges, its body read as JSON or text */
  static #failure(error: unknown): Observable<HttpErrorResponse | null> {
    return error instanceof SseResponseError && !error.response.ok
      ? defer(() => error.response.clone().text()).pipe(
        switchMap(text => defer(() => of<unknown>(JSON.parse(text))).pipe(catchError(() => of(text || null)))),
        catchError(() => of(null)),
        map(body => new HttpErrorResponse({
          error: body,
          headers: new HttpHeaders(Object.fromEntries(error.response.headers)),
          status: error.status,
          statusText: error.response.statusText,
          url: error.response.url || undefined,
        })),
      )
      : of(null);
  }

  static #missing(): never {
    throw new Error("withApiServices() needs provideApi({ services }) from @telperion/ng-pack/http in the same or a parent injector");
  }
}
