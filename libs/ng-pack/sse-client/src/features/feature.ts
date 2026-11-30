/**
 * Enum identifying different types of SSE features.
 */
export enum SseFeatureKind {
  InterceptorFunction,
  Reconnect,
}

/**
 * Base interface for SSE feature configurations.
 */
export interface SseFeature {
  kind: SseFeatureKind;
}
