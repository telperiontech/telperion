import { inject } from "@angular/core";
import { ApiServices, ApiSession, ApiUrl } from "@telperion/ng-pack/http";
import type { SseConnectionMessage, SseNextFn, SseRequest } from "@telperion/sse";
import { type Observable, switchMap } from "rxjs";

import type { SseInterceptor } from "./interceptor";
import { sseHttpErrorResponse } from "./sse-http-error";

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

        return target.authenticated ? this.#session.authorized(send, sseHttpErrorResponse) : send(null);
      }),
    );
  }

  static #missing(): never {
    throw new Error("withApiServices() needs provideApi({ services }) from @telperion/ng-pack/http in the same or a parent injector");
  }
}
