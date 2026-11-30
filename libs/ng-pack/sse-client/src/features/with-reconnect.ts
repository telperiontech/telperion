import type { SseReconnectOptions } from "@telperion/sse";

import { SseFeature, SseFeatureKind } from "./feature";

/**
 * Feature interface for reconnection options.
 * @internal
 */
export interface SseReconnectFeature extends SseFeature {
  kind: SseFeatureKind.Reconnect;
  options: SseReconnectOptions | false;
}

/**
 * Configures how the SSE client's streams reconnect; each stream can still override it.
 * Without it, streams reconnect with the defaults of `@telperion/sse`: after the server ends them, and after
 * failures other than refused responses, with a growing delay.
 *
 * @param options - Reconnection options, or `false` to never reconnect
 * @returns Array of SSE features to be used with `provideSseClient()`
 *
 * @example
 * ```typescript
 * provideSseClient(
 *   withSseReconnect({ count: 5, when: error => !(error instanceof SseResponseError) || error.status === 401 })
 * )
 * ```
 */
export function withSseReconnect(options: SseReconnectOptions | false): SseFeature[] {
  return [<SseReconnectFeature>{ kind: SseFeatureKind.Reconnect, options }];
}
