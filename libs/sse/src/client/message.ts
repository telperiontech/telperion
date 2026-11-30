import type { EventStreamItem, ServerSentEvent } from '../parser/server-sent-event';

/**
 * What one connection attempt emits: `open` once the response is accepted, then what the parser reads from its body
 */
export type SseConnectionMessage = { type: 'open'; response: Response } | EventStreamItem;

/**
 * What an event stream emits over all of its connections:
 * - `open`: a connection was accepted
 * - `event`: an event arrived
 * - `reconnecting`: a connection ended and the next one starts after `delay` milliseconds; `error` is why it
 *   failed, or `undefined` when the server ended it
 */
export type SseMessage =
  | { type: 'open'; response: Response }
  | { type: 'event'; event: ServerSentEvent }
  | { type: 'reconnecting'; delay: number; error?: unknown };
