import { SseFeature, SseFeatureKind } from "./feature";
import { SseInterceptorFunctionFeature } from "./with-interceptors";

/**
 * Configures default `fetch` options for the SSE client, merged into every connection attempt's `init`
 * by an interceptor. Per-call options win; headers are merged one by one.
 *
 * @param init - `fetch` options to apply as defaults
 * @returns Array of SSE features to be used with `provideSseClient()`
 *
 * @example
 * ```typescript
 * provideSseClient(
 *   withBaseInit({ credentials: 'include', headers: { 'x-client': 'web' } })
 * )
 * ```
 */
export function withBaseInit(init: RequestInit): SseFeature[] {
  return [
    <SseInterceptorFunctionFeature>{
      kind: SseFeatureKind.InterceptorFunction,
      interceptor(req, next) {
        return next({
          ...req,
          init: {
            ...init,
            ...req.init,
            headers: {
              ...Object.fromEntries(new Headers(init.headers)),
              ...Object.fromEntries(new Headers(req.init.headers)),
            },
          },
        });
      },
    },
  ];
}
