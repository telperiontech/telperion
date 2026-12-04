/**
 * One event as a server writes it. A parsed `ServerSentEvent` is one too.
 */
export interface OutgoingEvent {
  /**
   * The `event` field; without one the client sees the default `'message'`
   */
  type?: string;

  /**
   * The event's data: each of its lines (split on CRLF, LF or CR) is written as a `data` field
   */
  data: string;

  /**
   * The `id` field, the last event ID a reconnection sends as `Last-Event-ID`; without one it stays as it was
   */
  id?: string | number;
}

/**
 * What a server writes to an event stream, in order:
 * - `event`: an event
 * - `retry`: sets the client's reconnection time (milliseconds)
 * - `id`: sets the last event ID without an event
 * - `comment`: a comment, which clients ignore; often sent to keep a connection open
 *
 * Every `EventStreamItem` the parser reads is one too, so parsed items can be written back.
 */
export type OutgoingEventStreamItem =
  | { type: 'event'; event: OutgoingEvent }
  | { type: 'retry'; retry: number }
  | { type: 'id'; id: string | number }
  | { type: 'comment'; comment: string };
