import type { SseInterceptorFn } from "@telperion/sse";

import { SseFeature, SseFeatureKind } from "./feature";

/**
 * Feature interface for functional interceptors.
 * @internal
 */
export interface SseInterceptorFunctionFeature extends SseFeature {
  kind: SseFeatureKind.InterceptorFunction;
  interceptor: SseInterceptorFn;
}

/**
 * Configures functional interceptors for the SSE client.
 * Interceptors run in the order they are provided, on every connection attempt (reconnections included),
 * inside the injection context.
 *
 * @param interceptors - One or more functional interceptor functions
 * @returns Array of SSE features to be used with provideSseClient()
 *
 * @example
 * ```typescript
 * const authInterceptor: SseInterceptorFn = (req, next) =>
 *   next({ ...req, init: { ...req.init, headers: { ...req.init.headers, authorization: `Bearer ${inject(Session).token()}` } } });
 *
 * provideSseClient(
 *   withSseInterceptors(authInterceptor)
 * )
 * ```
 */
export function withSseInterceptors(...interceptors: SseInterceptorFn[]): SseFeature[] {
  return interceptors.map(interceptor => <SseInterceptorFunctionFeature>{
    kind: SseFeatureKind.InterceptorFunction,
    interceptor,
  });
}
