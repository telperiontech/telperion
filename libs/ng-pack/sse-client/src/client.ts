import { inject, Injectable, Injector, runInInjectionContext } from "@angular/core";
import { SseClient as BaseSseClient, type SseConnectOptions } from "@telperion/sse";
import { filter, map, type Observable } from "rxjs";

import { SSE_INTERCEPTORS, SSE_RECONNECT } from "./interceptor";

/**
 * Angular service for Server-Sent Events: the `SseClient` of `@telperion/sse` (over `fetch`, with headers,
 * reconnection and `Last-Event-ID` resume), configured from DI. Interceptors from `SSE_INTERCEPTORS` run on
 * every connection attempt inside the injection context, so they can `inject()`.
 *
 * @example
 * ```typescript
 * class MyComponent {
 *   private sseClient = inject(SseClient);
 *
 *   messages$ = this.sseClient.start('/api/events');
 *   events$ = this.sseClient.events('/api/events'); // { type, data, id }
 *   state$ = this.sseClient.connect('/api/events'); // open, event, reconnecting
 * }
 * ```
 */
@Injectable()
export class SseClient extends BaseSseClient {
  constructor() {
    const injector = inject(Injector);

    super({
      interceptors: (inject(SSE_INTERCEPTORS, { optional: true }) ?? []).map(
        interceptor => (request, next) => runInInjectionContext(injector, () => interceptor.sseIntercept(request, next)),
      ),
      reconnect: inject(SSE_RECONNECT, { optional: true }) ?? {},
    });
  }

  /**
   * The data of the stream's `message` events (events without an `event` field), over its reconnections.
   * For other event types and ids use `events()`, for the connection state `connect()`.
   *
   * @param url - The URL endpoint for the SSE connection
   * @param options - `fetch` options, `lastEventId` and reconnection options
   * @returns Observable stream of the events' data
   *
   * @example
   * ```typescript
   * this.sseClient.start('/api/notifications', { credentials: 'include' })
   *   .subscribe(data => console.log('Received:', data));
   * ```
   */
  start<T = string>(url: string, options?: SseConnectOptions): Observable<T> {
    return this.events(url, options).pipe(
      filter(event => event.type === 'message'),
      map(event => event.data as T),
    );
  }
}
