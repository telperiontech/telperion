import { toReadableStream } from '@telperion/rx-utils/to-readable-stream';
import { map, type Observable } from 'rxjs';

import { EventStreamFormatter } from './event-stream-formatter';
import type { OutgoingEventStreamItem } from './outgoing-event';

/**
 * A streamed `text/event-stream` `Response`, for anything that answers a `fetch` with one: Service Workers,
 * Deno, Bun, Cloudflare Workers, Node.js 20 or later (e.g. Hono, or the `Response` of a web-standard handler).
 */
export class EventStreamResponse {
  /**
   * The headers every event stream response has, unless the `init` given to {@link EventStreamResponse.from}
   * sets them
   */
  static readonly headers: Readonly<Record<string, string>> = {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
  };

  static readonly #encoder = new TextEncoder();

  /**
   * A response whose body writes the Observable's values as they come: text chunks as they are, items
   * (events, `retry`, `id`, comments) in the event stream format.
   *
   * The response ends when the Observable completes, and breaks off (a network error for the client, which
   * reconnects) when it errors. When the client aborts, the Observable is unsubscribed. The Observable is
   * subscribed when the response is created. There is no backpressure: chunks are queued as they come.
   *
   * ```typescript
   * import { interval, map } from 'rxjs';
   * import { EventStreamResponse } from '@telperion/sse/server';
   *
   * self.addEventListener('fetch', event => event.respondWith(
   *   EventStreamResponse.from(interval(1000).pipe(
   *     map(i => ({ type: 'event' as const, event: { data: `tick ${i}`, id: i } })),
   *   )),
   * ));
   * ```
   *
   * @param body$ The body: text chunks and items to write
   * @param init Status and headers; the event stream headers are added unless given
   */
  static from(body$: Observable<string | OutgoingEventStreamItem>, init: ResponseInit = {}): Response {
    return new Response(toReadableStream(body$.pipe(map(chunk => EventStreamResponse.#encode(chunk)))), {
      ...init,
      headers: EventStreamResponse.#headers(init.headers),
    });
  }

  static #encode(chunk: string | OutgoingEventStreamItem): Uint8Array {
    return EventStreamResponse.#encoder.encode(typeof chunk === 'string' ? chunk : EventStreamFormatter.item(chunk));
  }

  static #headers(init?: HeadersInit): Headers {
    const given = new Headers(init);

    return new Headers([...Object.entries(EventStreamResponse.headers).filter(([name]) => !given.has(name)), ...given]);
  }
}
