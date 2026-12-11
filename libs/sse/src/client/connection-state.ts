import type { ServerSentEvent } from '../parser/server-sent-event';

import type { SseConnectOptions } from './client-options';
import type { SseMessage } from './message';

/**
 * Where an event stream's connection stands:
 * - `connecting`: the first connection was not accepted yet
 * - `open`: a connection was accepted; `response` is its `Response`
 * - `reconnecting`: the next connection starts after `delay` milliseconds; `error` is why the last one failed,
 *   or `undefined` when the server ended it
 * - `closed`: the stream ended and no connection follows: the server ended it with reconnection off (`error` is
 *   `undefined`), or it failed past reconnection (`error` is why). The last status of a stream: the state stream
 *   then completes, it never errors.
 */
export type SseConnectionStatus = { type: 'connecting' } | Exclude<SseMessage, { type: 'event' }> | { type: 'closed'; error?: unknown };

/**
 * An event stream folded into what a view shows: the connection's status, the last event ID and the latest events
 */
export interface SseConnectionState {
  status: SseConnectionStatus;

  /**
   * The ID of the latest event, or the `lastEventId` the stream resumed from until one arrives
   */
  lastEventId: string | null;

  /**
   * The latest events, newest first, at most `keep` of them
   */
  events: ServerSentEvent[];
}

/**
 * Options of {@link SseClient.foldState}
 */
export interface SseFoldStateOptions {
  /**
   * How many of the latest events the state keeps
   *
   * @default 0
   */
  keep?: number;

  /**
   * The last event ID until the first event arrives: the `lastEventId` the stream resumes from
   *
   * @default null
   */
  lastEventId?: string | null;
}

/**
 * Options of {@link SseClient.state}: the stream's options, and how many of the latest events the state keeps
 */
export interface SseStateOptions extends SseConnectOptions, Pick<SseFoldStateOptions, 'keep'> {}
