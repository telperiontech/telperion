import type { HttpErrorResponse } from '@angular/common/http';
import { InjectionToken, type ProviderToken, type Signal } from '@angular/core';
import type { Observable, ObservableInput } from 'rxjs';

/**
 * The base URL of an API service: a value, a `Signal`, a `Promise` or an `Observable`.
 * Requests wait for the first value of a `Promise` or `Observable` (e.g. a runtime config that is still loading).
 */
export type ApiBaseUrl = string | Signal<string> | Promise<string> | Observable<string>;

/**
 * The session side of the API: the access token, how to renew it and what to do when the session is over.
 * Implement it in the app's session service and give that class to `provideApi({ auth })`.
 *
 * ```ts
 * @Injectable({ providedIn: 'root' })
 * export class SessionService implements ApiAuth {
 *   readonly #http = inject(HttpClient);
 *   readonly token = localStorageSignal<string>('session', 'token');
 *
 *   refresh() {
 *     return this.#http.post<{ token: string }>('@/auth/refresh', null, { withCredentials: true })
 *       .pipe(map(({ token }) => token), tap(token => this.token.set(token)));
 *   }
 *
 *   end() {
 *     this.token.delete();
 *   }
 * }
 * ```
 */
export interface ApiAuth {
  /**
   * The current access token, sent as `Authorization: Bearer <token>` with `@@` requests.
   *
   * It may come asynchronously, as a `Promise` or `Observable` (e.g. from a host app that renews the token
   * before it hands it over): the request waits for its first value, and a source that completes without one
   * means no token. When it fails, the request fails with its error and the session does not end.
   * Called again for every request and every retry.
   */
  token(): string | null | undefined | ObservableInput<string | null | undefined>;

  /**
   * Gets a new access token after a request failed as `expired`. Requests that fail at the same time
   * share one call. Without it, an expired token ends the session at once.
   * Send it as an anonymous `@` request, so its own failure does not start another refresh.
   */
  refresh?(): ObservableInput<string>;

  /**
   * Whether a failed `@@` request means the access token is no longer valid
   *
   * @default status 401
   */
  expired?(error: HttpErrorResponse): boolean;

  /**
   * The session is over: the token expired and there is no `refresh`, the refresh failed, or the request
   * failed as `expired` again with the new token. The request still fails with its error.
   *
   * Not called when the refresh failed with an `HttpErrorResponse` that says nothing about the session (status 0,
   * 408, 429 or 5xx): the next request that fails as `expired` tries again.
   *
   * @param error The refresh's error, or the request's
   */
  end?(error: unknown): void;
}

/**
 * Sends a request like the browser's `fetch`. An app that shows this one gives such a function when it keeps the access
 * token to itself: it adds the token, renews it, and answers with the response.
 */
export type ApiFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Who holds the session of the API: this app ({@link ApiAuth}), or whoever gave it a `fetch` */
export type ApiSessionOptions =
  | {
    /**
     * The class (or token) of the app's {@link ApiAuth}, injected on the first `@@` request; without it `@@` requests
     * are sent without a token
     */
    auth?: ProviderToken<ApiAuth>;
    fetch?: undefined;
  }
  | {
    /**
     * Sends the `@@` requests, with the session of somebody else: a micro frontend gets it from its shell, so the
     * access token stays there. Interceptors after `apiInterceptor` do not see these requests.
     */
    fetch: ApiFetch;
    auth?: undefined;
  };

/**
 * Options of `provideApi()`
 */
export type ApiOptions = ApiSessionOptions & {
  /**
   * The base URL of each service by name; `''` is the default service (`@@/path`, `@/path`).
   * A function is called once, when the service is first used, in the injection context and gives the base URL,
   * e.g. `() => inject(AppConfig).value$.pipe(map(config => config.apiBaseUrl))`.
   */
  services: Readonly<Record<string, ApiBaseUrl | (() => ApiBaseUrl)>>;
};

/**
 * The options given to `provideApi()`
 */
export const API_OPTIONS = new InjectionToken<ApiOptions>('API_OPTIONS');
