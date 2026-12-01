import type { SseInterceptor } from "../interceptor";

import { SseFeature, SseFeatureKind } from "./feature";

/**
 * Feature interface for an interceptor created in the injection context when `SseClient` is created, so its
 * dependencies are resolved (and missing ones reported) then, not on a connection attempt.
 * @internal
 */
export interface SseInterceptorFactoryFeature extends SseFeature {
  kind: SseFeatureKind.InterceptorFactory;
  factory: () => SseInterceptor;
}
