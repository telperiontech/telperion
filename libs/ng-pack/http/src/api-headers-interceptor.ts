import type { HttpInterceptorFn } from '@angular/common/http';

import { ApiUrl } from './api-url';

/**
 * Options of {@link apiHeadersInterceptor}
 */
export interface ApiHeadersOptions {
  /**
   * The headers to add, read for each request in the interceptor's injection context: a signal, or a
   * function that injects one, e.g. `() => inject(ActiveTenant).headers()`
   */
  headers: () => Readonly<Record<string, string>>;

  /**
   * The service whose requests get the headers, `''` for the default service
   *
   * @default ''
   */
  service?: string;

  /**
   * Whether the headers go on authenticated requests (`@@service/…`, with the access token) or on
   * anonymous ones (`@service/…`)
   *
   * @default true
   */
  authenticated?: boolean;
}

/**
 * An interceptor that adds headers to the requests of one API service (`@@<service>/…` URLs of
 * `provideApi()`), e.g. the tenant or organization a user works in. Other requests, including those
 * to other services and full URLs, pass as they are. The headers are read for each request, so they
 * follow the signal they come from.
 *
 * Put it before `apiInterceptor`, which turns the `@@` URL into the full URL. A token refresh sends
 * the request again with the same headers.
 *
 * @example
 * ```ts
 * provideHttpClient(withInterceptors([
 *   apiHeadersInterceptor({ headers: () => inject(ActiveOrganization).headers() }),
 *   apiInterceptor,
 * ]))
 * ```
 *
 * @param options The headers, and the service and access of the requests that get them
 */
export function apiHeadersInterceptor({ headers, service = '', authenticated = true }: ApiHeadersOptions): HttpInterceptorFn {
  const matches = (url: ApiUrl | null) => url?.service === service && url.authenticated === authenticated;

  return (request, next) => next(request.clone({ setHeaders: matches(ApiUrl.parse(request.url)) ? { ...headers() } : {} }));
}
