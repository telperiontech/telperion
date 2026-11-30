import { Provider } from "@angular/core";

import { SseClient } from "./client";
import { SseFeature, SseFeatureKind, SseInterceptorFunctionFeature, SseReconnectFeature } from "./features";
import { SSE_INTERCEPTORS, SSE_RECONNECT } from "./interceptor";

/**
 * Provides the SseClient service with optional features.
 * Configure SSE client with interceptors and other features using a functional API.
 *
 * @param features - Optional feature configurations (e.g., withSseInterceptors())
 * @returns Array of Angular providers
 *
 * @example
 * ```typescript
 * import { provideSseClient, withSseInterceptors, withSseReconnect } from '@telperion/ng-pack/sse-client';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideSseClient(
 *       withSseInterceptors(loggingInterceptor, authInterceptor),
 *       withSseReconnect({ count: 5 })
 *     )
 *   ]
 * };
 * ```
 */
export function provideSseClient(...features: SseFeature[][]): Provider[] {
  const all = features.flat();
  const interceptorFns = all
    .filter((feature): feature is SseInterceptorFunctionFeature => feature.kind === SseFeatureKind.InterceptorFunction)
    .map(feature => ({
      provide: SSE_INTERCEPTORS,
      useValue: {
        sseIntercept: feature.interceptor,
      },
      multi: true,
    }));
  const reconnect = all
    .filter((feature): feature is SseReconnectFeature => feature.kind === SseFeatureKind.Reconnect)
    .map(feature => ({ provide: SSE_RECONNECT, useValue: feature.options }));

  return [
    {
      provide: SseClient,
      useClass: SseClient
    },
    ...interceptorFns,
    ...reconnect,
  ];
}
