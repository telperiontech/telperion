## The format

An event stream is a `200` response with `Content-Type: text/event-stream`, written as it goes. Each event is a block of `field: value` lines, ended by a blank line.

```text
retry: 5000

id: 41
event: price
data: {"symbol":"ACME","price":12.5}

: a comment, e.g. a keep-alive every 15 seconds

id: 42
data: first line
data: second line

```

| Field | |
| --- | --- |
| `data` | One line of the event's data; several are joined with line feeds |
| `event` | The event's type; `message` without one |
| `id` | The last event ID; the client sends it back as `Last-Event-ID` when it reconnects |
| `retry` | The reconnection time in milliseconds |

## Writing it: @telperion/sse/server

`EventStreamFormatter` writes each block, the write side of the parser: what it writes, `EventStreamParser` reads back as it was sent. It splits multi-line data into `data` fields, and throws a `RangeError` for values that would break the format, such as a line break in an event type or ID.

```ts
import { EventStreamFormatter } from '@telperion/sse/server';

EventStreamFormatter.event({ type: 'greeting', data: 'hello\nworld', id: 1 });
// 'event: greeting\ndata: hello\ndata: world\nid: 1\n\n'

EventStreamFormatter.retry(5000); // 'retry: 5000\n\n'
EventStreamFormatter.comment('keep-alive'); // ': keep-alive\n\n'
```

`EventStreamFormatter.format()` is the same as an RxJS operator over items (`event`, `retry`, `id`, `comment`), symmetric to `EventStreamParser.parse()`.

## A streamed Response

`EventStreamResponse.from()` turns an Observable into a `Response` that writes its values as they come: text chunks as they are, items in the event stream format. It sets `content-type: text/event-stream; charset=utf-8` and `cache-control: no-store` unless you give your own.

- When the Observable completes, the response ends; the client reconnects after `retry`.
- When it errors, the connection breaks, as a network error would.
- When the client aborts, the Observable is unsubscribed.

It works wherever a handler answers with a web `Response`: Service Workers, Deno, Bun, Cloudflare Workers, and Node.js 20 or later behind a web-standard framework such as Hono.

## Resume after Last-Event-ID

Give events an `id`, and when a request arrives with a `Last-Event-ID` header, send what came after it. The client then misses nothing across reconnections.

```ts
import { EventStreamResponse } from '@telperion/sse/server';
import { concat, from, map } from 'rxjs';

export function handle(request: Request): Response {
  const after = Number(request.headers.get('last-event-id') ?? 0);

  return EventStreamResponse.from(
    concat(from(feed.since(after)), feed.entries$).pipe(
      map(entry => ({ type: 'event' as const, event: { id: entry.id, data: JSON.stringify(entry) } })),
    ),
  );
}
```

The live demos on these pages are served this way: the lab's Service Worker answers each request with `EventStreamResponse.from()`, and its scenarios write their blocks with `EventStreamFormatter`.

## Refuse with a status

A status other than 2xx (or another content type) reaches the client as an `SseResponseError` with the `Response`, so send a body that says why. By default the client then stops; it reconnects only when its `when` option says the failure may heal.

## Behind a proxy

Proxies and compression can hold back a streamed body. Turn buffering off for the stream, e.g. `X-Accel-Buffering: no` for nginx, and send a comment now and then so idle connections are not closed.
