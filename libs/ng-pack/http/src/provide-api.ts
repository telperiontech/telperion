import type { HttpInterceptorFn } from '@angular/common/http';
import { type EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';

import { ApiGateway } from './api-gateway';
import { API_OPTIONS, type ApiOptions } from './api-options';
import { ApiServices } from './api-services';
import { ApiSession } from './api-session';

/**
 * Sets up the API services and the session that `apiInterceptor` uses.
 *
 * Requests address a service with a prefix instead of a full URL:
 *
 * | URL | Sent to | Access token |
 * | --- | --- | --- |
 * | `@@/projects` | default service (`''`) | yes |
 * | `@@billing/invoices` | `billing` service | yes |
 * | `@/auth/login` | default service | no |
 * | `@billing/plans` | `billing` service | no |
 * | anything else | unchanged | unchanged |
 *
 * ```ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideHttpClient(withInterceptors([apiInterceptor])),
 *     provideApi({
 *       services: {
 *         '': () => inject(AppConfig).value$.pipe(map(config => config.apiBaseUrl)),
 *         billing: 'https://billing.example.com',
 *       },
 *       auth: SessionService,
 *     }),
 *   ],
 * };
 * ```
 *
 * The `auth` service is injected on the first `@@` request, and each service's factory is called when that
 * service is first used, once and in the injection context. So both may depend on services that send requests
 * while they are created (e.g. a config service that loads `@/config` in its constructor): an `@` request goes
 * out without them, and an `@@` request sent while the `auth` service is still being created waits until it is.
 *
 * An app inside another one, such as a micro frontend, gives the `fetch` it got from there instead of `auth`: `@@` requests
 * then go out with the session of the app around it, and the access token stays there.
 *
 * ```ts
 * provideApi({ services: context.api, fetch: context.fetch })
 * ```
 *
 * `provideApi()` also provides {@link ApiServices} and {@link ApiSession} for other transports, e.g.
 * `withApiServices()` of `@telperion/ng-pack/sse-client`.
 *
 * @param options The base URL of each service and the session's {@link ApiAuth}
 */
export function provideApi(options: ApiOptions): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: API_OPTIONS, useValue: options }, ApiServices, ApiSession, ApiGateway]);
}

/**
 * Sends `@@<service>/<path>` and `@<service>/<path>` requests to the services of `provideApi()`,
 * with the access token on `@@` requests. When a `@@` request fails because the token expired,
 * the token is renewed once (one refresh for every request failing meanwhile) and the request is
 * sent again; when that is not possible, the session ends. Other URLs pass through.
 *
 * ```ts
 * provideHttpClient(withInterceptors([apiInterceptor]))
 * ```
 */
export const apiInterceptor: HttpInterceptorFn = (request, next) => inject(ApiGateway).handle(request, next);
