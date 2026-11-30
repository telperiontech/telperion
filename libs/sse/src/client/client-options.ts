import type { SseInterceptorFn } from './request';

/**
 * When and how an event stream reconnects. A connection the server ends is always followed by the next one;
 * a failed one (network error, refused response, broken body) only while `when` allows it.
 */
export interface SseReconnectOptions {
  /**
   * The reconnection time (milliseconds) until the server sets one with a `retry` field
   *
   * @default 3 seconds
   */
  retry?: number;

  /**
   * How many failures in a row to retry before the stream errors; a connection that opens resets the count
   *
   * @default Infinity
   */
  count?: number;

  /**
   * Milliseconds to wait before the next connection
   *
   * @param failures Failed attempts in a row, `0` after a connection the server ended
   * @param retry The reconnection time: the server's latest `retry` field, or the `retry` option
   * @default `retry` after an ended connection, then doubling for each failure in a row, up to 30 seconds
   */
  delay?: (failures: number, retry: number) => number;

  /**
   * Whether a failure may heal, so the stream reconnects instead of erroring
   *
   * @default anything but a {@link SseResponseError} (as `EventSource`, which gives up on refused responses)
   */
  when?: (error: unknown) => boolean;
}

/**
 * Options of {@link SseClient}
 */
export interface SseClientOptions {
  /**
   * Run in order on every connection attempt, reconnections included
   */
  interceptors?: SseInterceptorFn[];

  /**
   * Default reconnection options of the client's streams; `false` never reconnects
   */
  reconnect?: SseReconnectOptions | false;
}

/**
 * Options of one stream: `fetch` options, where to resume, and how to reconnect
 */
export interface SseConnectOptions extends RequestInit {
  /**
   * Resume after this event: sent as `Last-Event-ID` on the first connection
   *
   * @default none
   */
  lastEventId?: string | null;

  /**
   * Reconnection options, over the client's; `false` never reconnects: the stream completes when the server ends
   * it and errors when it fails
   */
  reconnect?: SseReconnectOptions | false;
}
