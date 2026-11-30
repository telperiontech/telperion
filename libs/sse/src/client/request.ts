import type { Observable } from 'rxjs';

import type { SseConnectionMessage } from './message';

/**
 * One connection attempt of an event stream, as interceptors see it
 */
export interface SseRequest {
  /**
   * The stream's URL
   */
  url: string;

  /**
   * `fetch` options: headers (e.g. `Authorization`), method, body, credentials …
   */
  init: RequestInit;

  /**
   * Sent as the `Last-Event-ID` header; `null` sends none. Reconnections set it to the last event ID seen.
   */
  lastEventId: string | null;
}

/**
 * Passes a request to the next interceptor, and finally to `fetch`
 */
export type SseNextFn = (request: SseRequest) => Observable<SseConnectionMessage>;

/**
 * Intercepts each connection attempt, reconnections included: it can change the request (add a fresh token,
 * rewrite the URL) or the attempt's messages (log, map errors).
 *
 * ```typescript
 * const auth = (token$: Observable<string>): SseInterceptorFn => (request, next) =>
 *   token$.pipe(
 *     take(1),
 *     switchMap(token => next({ ...request, init: { ...request.init, headers: { ...request.init.headers, authorization: `Bearer ${token}` } } })),
 *   );
 * ```
 */
export type SseInterceptorFn = (request: SseRequest, next: SseNextFn) => Observable<SseConnectionMessage>;
