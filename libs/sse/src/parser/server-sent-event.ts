/**
 * One event of a `text/event-stream` body
 */
export interface ServerSentEvent {
  /**
   * The event's `event` field, or `'message'` without one
   */
  type: string;

  /**
   * The event's `data` fields, joined with line feeds
   */
  data: string;

  /**
   * The last event ID: the latest `id` field the stream sent, carried over to later events as in `EventSource`
   * (`''` before the first one). It is what a reconnection sends as `Last-Event-ID`.
   */
  id: string;
}

/**
 * What the parser reads from an event stream, in order:
 * - `event`: an event was dispatched
 * - `retry`: the stream set the reconnection time (milliseconds) with a `retry` field
 * - `id`: the last event ID changed without an event (an `id` field in a block without `data`)
 */
export type EventStreamItem =
  | { type: 'event'; event: ServerSentEvent }
  | { type: 'retry'; retry: number }
  | { type: 'id'; id: string };
