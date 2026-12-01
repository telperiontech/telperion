import { InjectionToken } from "@angular/core";
import type { SseConnectionMessage, SseNextFn, SseReconnectOptions, SseRequest } from "@telperion/sse";
import type { Observable } from "rxjs";

export type { SseConnectionMessage, SseInterceptorFn, SseNextFn, SseRequest } from "@telperion/sse";

/**
 * Class-based interceptor interface for SSE requests, in the pattern of Angular's `HttpInterceptor`.
 * It runs on every connection attempt, reconnections included, inside the injection context.
 */
export interface SseInterceptor {
  sseIntercept(request: SseRequest, next: SseNextFn): Observable<SseConnectionMessage>;
}

/**
 * Injection token for providing SSE interceptors.
 * Use with multi: true to provide multiple interceptors.
 */
export const SSE_INTERCEPTORS = new InjectionToken<SseInterceptor[]>('Telperion/SSE_INTERCEPTORS');

/**
 * Injection token for the default reconnection options of `SseClient`; `false` never reconnects.
 * Provided by `withSseReconnect()`.
 */
export const SSE_RECONNECT = new InjectionToken<SseReconnectOptions | false>('Telperion/SSE_RECONNECT');
