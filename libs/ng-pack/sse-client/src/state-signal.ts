import { inject, type Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import type { SseConnectionState, SseStateOptions } from "@telperion/sse";

import { SseClient } from "./client";

export type { SseConnectionState, SseConnectionStatus, SseStateOptions } from "@telperion/sse";

/**
 * An event stream's connection state as a signal: `SseClient.state()` of the injected `SseClient`, which
 * starts with `connecting` and then holds the status, the last event ID and the latest `keep` events.
 *
 * Call it in an injection context (a field initializer, a constructor): the stream opens at once and closes
 * when that context is destroyed, e.g. with its component. When the stream ends, the status is `closed`, with the
 * `error` if it failed. With `@telperion/sse` 2 reading the signal never throws; with 1.x, a failed stream makes it
 * throw that error, as with `toSignal()`.
 *
 * @param url - The stream's URL
 * @param options - `fetch` options, `lastEventId`, reconnection options, and `keep`: how many of the latest
 *   events the state keeps
 *
 * @example
 * ```typescript
 * @Component({
 *   template: `
 *     <p>{{ ticks().status.type }}</p>
 *     @for (tick of ticks().events; track tick.id) {
 *       <li>{{ tick.data }}</li>
 *     }
 *   `,
 * })
 * export class Ticker {
 *   protected readonly ticks = sseStateSignal('/api/ticks', { keep: 6 });
 * }
 * ```
 */
export function sseStateSignal(url: string | URL, options?: SseStateOptions): Signal<SseConnectionState> {
  return toSignal(inject(SseClient).state(url, options), { requireSync: true });
}
