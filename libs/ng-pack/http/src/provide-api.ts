import type { HttpInterceptorFn } from '@angular/common/http';
import { type EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';

import { ApiGateway } from './api-gateway';
import { API_OPTIONS, type ApiOptions } from './api-options';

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
 * @param options The base URL of each service and the session's {@link ApiAuth}
 */
export function provideApi(options: ApiOptions): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: API_OPTIONS, useValue: options }, ApiGateway]);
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
