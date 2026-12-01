import { Provider } from "@angular/core";

import { SseClient } from "./client";
import { SseFeature, SseFeatureKind, SseInterceptorFactoryFeature, SseInterceptorFunctionFeature, SseReconnectFeature } from "./features";
import { SSE_INTERCEPTORS, SSE_RECONNECT } from "./interceptor";

/**
 * Provides the SseClient service with optional features.
 * Configure SSE client with interceptors and other features using a functional API.
 * Interceptors run in the order of their features.
 *
 * @param features - Optional feature configurations (e.g., withSseInterceptors())
 * @returns Array of Angular providers
 *
 * @example
 * ```typescript
 * import { provideSseClient, withApiServices, withSseInterceptors, withSseReconnect } from '@telperion/ng-pack/sse-client';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideSseClient(
 *       withApiServices(),
 *       withSseInterceptors(loggingInterceptor),
 *       withSseReconnect({ count: 5 })
 *     )
 *   ]
 * };
 * ```
 */
export function provideSseClient(...features: SseFeature[][]): Provider[] {
  const all = features.flat();
  const interceptors = all
    .filter((feature): feature is SseInterceptorFunctionFeature | SseInterceptorFactoryFeature =>
      feature.kind === SseFeatureKind.InterceptorFunction || feature.kind === SseFeatureKind.InterceptorFactory,
    )
    .map(feature => (feature.kind === SseFeatureKind.InterceptorFunction
      ? { provide: SSE_INTERCEPTORS, useValue: { sseIntercept: feature.interceptor }, multi: true }
      : { provide: SSE_INTERCEPTORS, useFactory: feature.factory, multi: true }));
  const reconnect = all
    .filter((feature): feature is SseReconnectFeature => feature.kind === SseFeatureKind.Reconnect)
    .map(feature => ({ provide: SSE_RECONNECT, useValue: feature.options }));

  return [
    {
      provide: SseClient,
      useClass: SseClient
    },
    ...interceptors,
    ...reconnect,
  ];
}
