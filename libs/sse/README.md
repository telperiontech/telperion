# @telperion/sse

[![npm](https://img.shields.io/npm/v/@telperion/sse.svg)](https://www.npmjs.com/package/@telperion/sse)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=sse)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=sse)

Server-Sent Events over `fetch`, framework-agnostic: a spec-compliant event stream parser and writer, a streamed `Response` for servers and workers, and a client with headers, interceptors, reconnection and `Last-Event-ID` resume. Streams are RxJS Observables that `for await` can read too.

**Documentation:** [open-source.telperion.tr/sse](https://open-source.telperion.tr/sse)

```bash
npm install @telperion/sse rxjs
```

## Why not `EventSource`?

`EventSource` sends no headers, only GET requests, says nothing about why a connection failed, and only sends `Last-Event-ID` on its own reconnections. `@telperion/sse` reads the stream with `fetch`, so it can:

- send an `Authorization` header (no tokens in URLs, which end up in logs), POST a body, use any `fetch` option
- tell a refused response (`SseResponseError` with the `Response`) from a dropped connection
- run interceptors on every connection attempt, e.g. to take a fresh token on each reconnection
- resume after a given event (`lastEventId`), and choose when and how fast to reconnect

## Entry points

| Import path | Contents |
| --- | --- |
| `@telperion/sse` | everything below |
| `@telperion/sse/client` | `SseClient`, `SseStream`, `SseResponseError`, message, request and option types |
| `@telperion/sse/parser` | `EventStreamParser`, `ServerSentEvent`, `EventStreamItem` |
| `@telperion/sse/server` | `EventStreamResponse`, `EventStreamFormatter`, `OutgoingEvent`, `OutgoingEventStreamItem` |

Requires `rxjs` 7, and the global `fetch`, `TextDecoderStream` and web streams (browsers, Node.js 20 or later, Deno, workers).

## Client

```typescript
import { SseClient } from '@telperion/sse';

const client = new SseClient();

// Events: { type, data, id }
client.events('/api/events', { headers: { authorization: `Bearer ${token}` } })
  .subscribe(event => console.log(event.type, event.data));

// Or with for await; leaving the loop closes the connection
for await (const event of client.events('/api/events')) {
  if (event.type === 'done') break;
}
```

Streams are cold: each subscription (or loop) opens its own connection, and unsubscribing (or leaving the loop) aborts it. Share one with RxJS `share()` if several consumers need it.

### Connection state

`connect()` emits the events together with the connection's ups and downs, e.g. to show "reconnecting…":

```typescript
client.connect('/api/events').subscribe(message => {
  switch (message.type) {
    case 'open': // a connection was accepted; message.response is the Response
    case 'event': // message.event
    case 'reconnecting': // the next connection starts after message.delay ms; message.error is why, if it failed
  }
});
```

`events(url, options)` is `connect()` with only the events.

`state(url, options)` folds those messages into what a view shows, starting with `connecting`. `keep` sets how many of the latest events it holds (default `0`):

```typescript
client.state('/api/ticks', { keep: 5 }).subscribe(({ status, lastEventId, events }) => {
  // status: { type: 'connecting' } | { type: 'open', response } | { type: 'reconnecting', delay, error? } | { type: 'closed', error? }
  // lastEventId: the latest event's id, or the `lastEventId` option until one arrives
  // events: the latest 5 events, newest first
});
```

When the stream ends for good (the server ended it with `reconnect: false`, or it failed past reconnection), the last state has the status `closed`, with the `error` if it failed, and the state stream completes. It never errors (`connect()` and `events()` still do), so a view reads every end of the stream from the state:

```typescript
client.state('/api/ticks').subscribe(({ status }) => {
  // …, then { type: 'closed' } or { type: 'closed', error }
});
```

For a `connect()` stream already at hand (e.g. shared), the same fold is an operator: `messages.pipe(SseClient.foldState({ keep: 5 }))`.

### Options

Each stream takes `fetch` options (headers, method, body, credentials, …; `accept: text/event-stream` and `cache: 'no-store'` unless given), and:

- `lastEventId`: resume after this event, sent as `Last-Event-ID` on the first connection
- `reconnect`: reconnection options over the client's, or `false`

### Reconnection

A connection the server ends is followed by the next one, as with `EventSource`; a failed one only while `when` allows it. Each reconnection sends the last event ID seen as `Last-Event-ID`, and events carry it over (`event.id`).

| Option | Default | |
| --- | --- | --- |
| `retry` | 3 seconds | The reconnection time until the server sends a `retry` field |
| `delay(failures, retry)` | `retry`, doubling per failure in a row, up to 30 s | Milliseconds before the next connection; `failures` is `0` after a connection the server ended |
| `when(error)` | anything but `SseResponseError` | Whether a failure may heal; otherwise the stream errors |
| `count` | `Infinity` | Failures in a row before the stream errors; a connection that opens resets it |

Pass `reconnect: false` to never reconnect: the stream then completes when the server ends it and errors when it fails.

```typescript
import { SseClient, SseResponseError } from '@telperion/sse';

const client = new SseClient({
  reconnect: {
    // a 401 may heal with a fresh token from the interceptor below
    when: error => !(error instanceof SseResponseError) || error.status === 401 || error.status >= 500,
    count: 10,
  },
});
```

A refused response is an `SseResponseError` with the `status` and the unread `Response`, so its body can be read (`await error.response.json()`).

### Interceptors

Interceptors run in order on every connection attempt, reconnections included. They get the request (`url`, `init`, `lastEventId`) and `next`, and return the attempt's messages: they can change the request, wait for something first, or map the messages and errors.

```typescript
import { type SseInterceptorFn, SseClient } from '@telperion/sse';
import { switchMap, take } from 'rxjs';

const auth: SseInterceptorFn = (request, next) =>
  accessToken$.pipe(
    take(1),
    switchMap(token => next({ ...request, init: { ...request.init, headers: { ...request.init.headers, authorization: `Bearer ${token}` } } })),
  );

const client = new SseClient({ interceptors: [auth] });
```

## Parser

`EventStreamParser.parse()` is an RxJS operator that turns decoded text chunks of a `text/event-stream` body into what the stream says, as the [HTML standard](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream) describes it:

- `{ type: 'event', event }`: an event, `{ type, data, id }`. `type` defaults to `'message'`, `data` joins the `data` lines with line feeds, and `id` is the last event ID, which carries over to later events (`''` before the first one)
- `{ type: 'retry', retry }`: a `retry` field set the reconnection time
- `{ type: 'id', id }`: the last event ID changed in a block without `data`

Chunks may split lines anywhere; CRLF, LF and CR all end lines; comments, unknown fields and blocks without `data` are skipped; a leading byte order mark is ignored, and an event the stream ends before completing is dropped.

```typescript
import { EventStreamParser } from '@telperion/sse/parser';
import { filter, from, map } from 'rxjs';

from(response.body.pipeThrough(new TextDecoderStream()))
  .pipe(
    EventStreamParser.parse(),
    filter(item => item.type === 'event'),
    map(item => item.event),
  )
  .subscribe(event => console.log(event.data));
```

`parse(lastEventId)` starts from a given last event ID.

## Server

`@telperion/sse/server` is the write side: it answers a request with an event stream wherever a handler returns a web `Response`, such as Service Workers, Deno, Bun, Cloudflare Workers or Node.js 20 or later (e.g. Hono). It has no Node.js-only imports.

`EventStreamResponse.from(body$, init?)` returns a streamed `Response` whose body writes the Observable's values as they come: text chunks as they are, and items in the event stream format:

- `{ type: 'event', event: { type?, data, id? } }`: an event; each line of `data` becomes a `data` field
- `{ type: 'retry', retry }`: sets the client's reconnection time (milliseconds)
- `{ type: 'id', id }`: sets the last event ID without an event
- `{ type: 'comment', comment }`: a comment, which clients ignore (e.g. to keep a connection open)

```typescript
import { EventStreamResponse } from '@telperion/sse/server';
import { interval, map, merge } from 'rxjs';

self.addEventListener('fetch', event => event.respondWith(
  EventStreamResponse.from(merge(
    interval(1000).pipe(map(i => ({ type: 'event' as const, event: { type: 'tick', data: `${i}`, id: i } }))),
    interval(15000).pipe(map(() => ({ type: 'comment' as const, comment: 'keep-alive' }))),
  )),
));
```

- It sets `content-type: text/event-stream; charset=utf-8` and `cache-control: no-store`, unless the `init` headers set them; the status and other headers come from `init`.
- The response ends when the Observable completes, and breaks off (a network error, after which `SseClient` reconnects) when it errors. When the client aborts, the Observable is unsubscribed.
- The Observable is subscribed when the response is created. There is no backpressure: chunks are queued as they come (see [`toReadableStream`](https://github.com/telperiontech/telperion/tree/main/libs/rx-utils#toreadablestream)).

`EventStreamFormatter` writes the format itself; each method returns one block, ending with the blank line that dispatches it: `event({ type?, data, id? })`, `retry(ms)`, `id(id)`, `comment(text)` and `item(item)`. `format()` is the operator symmetric to `EventStreamParser.parse()`, and every item the parser reads can be written back. A value that would break the format (a line break in an event type or ID, a NUL in an ID, a negative or fractional `retry`) throws a `RangeError`.

```typescript
import { EventStreamFormatter } from '@telperion/sse/server';
import { of } from 'rxjs';

EventStreamFormatter.event({ type: 'greeting', data: 'hello\nworld', id: 1 });
// 'event: greeting\ndata: hello\ndata: world\nid: 1\n\n'

of({ type: 'retry' as const, retry: 5000 }).pipe(EventStreamFormatter.format()); // 'retry: 5000\n\n'
```

## Angular

[`@telperion/ng-pack/sse-client`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/sse-client) provides this client through DI, with interceptors that can `inject()`.

## Migrating from 1.x

`state()` and `SseClient.foldState()` no longer error. When the stream fails past reconnection, the last state is `{ status: { type: 'closed', error } }` and the state stream completes. Read `status.error` where you caught the error of `state()`, and drop a `catchError` that only kept the last state. `connect()` and `events()` are unchanged: they still error.

```typescript
// 1.x
client.state(url).pipe(catchError(() => EMPTY));
// 2.0
client.state(url);
```

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/sse/LICENSE) © Telperion Technology
