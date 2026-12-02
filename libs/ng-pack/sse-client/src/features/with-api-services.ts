import { ApiSseInterceptor } from "../api-sse-interceptor";

import { SseFeature, SseFeatureKind } from "./feature";
import { SseInterceptorFactoryFeature } from "./with-interceptor-factory";

/**
 * Resolves `@@<service>/<path>` and `@<service>/<path>` URLs with the services of `provideApi()` from
 * `@telperion/ng-pack/http`, as `apiInterceptor` does for `HttpClient`:
 *
 * - the URL goes to the service's base URL, once it has a value (a `Signal`, `Promise` or `Observable` is waited for)
 * - `@@` connections send `Authorization: Bearer <token>`, read again on every attempt, so reconnections send the
 *   current token
 * - when an `@@` connection is refused as expired (`ApiAuth.expired`, status 401 by default), the token is renewed
 *   once, with the same refresh as the `HttpClient` requests failing meanwhile, and the connection is tried again;
 *   when that is not possible the session ends and the stream fails with the `SseResponseError` (`sseHttpErrorResponse()`
 *   reads it as an `HttpErrorResponse` with its body)
 * - other URLs pass through
 *
 * It needs `provideApi()` in the same or a parent injector; without it, creating `SseClient` throws.
 *
 * @returns Array of SSE features to be used with `provideSseClient()`
 *
 * @example
 * ```typescript
 * providers: [
 *   provideApi({ services: { '': () => inject(AppConfig).apiBaseUrl$ }, auth: SessionService }),
 *   provideSseClient(withApiServices()),
 * ]
 *
 * notifications$ = inject(SseClient).start('@@/notifications');
 * ```
 */
export function withApiServices(): SseFeature[] {
  return [
    <SseInterceptorFactoryFeature>{
      kind: SseFeatureKind.InterceptorFactory,
      factory: () => new ApiSseInterceptor(),
    },
  ];
}
