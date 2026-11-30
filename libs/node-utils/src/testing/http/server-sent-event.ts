/**
 * One event of a `text/event-stream` response
 */
export interface ServerSentEvent {
  /**
   * The event's `id` field, or `null` without one
   */
  id: string | null;

  /**
   * The event's `event` field, or `'message'` without one
   */
  type: string;

  /**
   * The event's `data` fields, joined with line feeds
   */
  data: string;
}
