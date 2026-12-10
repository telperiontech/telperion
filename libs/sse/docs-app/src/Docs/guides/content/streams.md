## A stream is an Observable

`SseClient` reads an event stream with `fetch` and gives you an RxJS Observable. Each event is `{ type, data, id }`: `type` is the `event` field (`'message'` without one), `data` joins the `data` lines with line feeds, and `id` is the last event ID.

```ts
import { SseClient } from '@telperion/sse';

const client = new SseClient();

client.events('/api/events', { headers: { authorization: `Bearer ${token}` } })
  .subscribe(event => console.log(event.type, event.data));
```

The second argument takes every `fetch` option: headers, method, body, credentials, a signal. `accept: text/event-stream` and `cache: 'no-store'` are sent unless you give your own.

## Streams are cold

Nothing is sent until you subscribe. Each subscription opens its own connection, and unsubscribing aborts it. When several parts of an app need the same stream, share one connection with RxJS:

```ts
const notifications$ = client.events('/api/notifications').pipe(share());
```

## for await

The streams are async iterables too. Leaving the loop with `break`, `return` or a thrown error closes the connection. Events that arrive while the loop body is busy wait in a buffer, so the server is not slowed down.

```ts
for await (const event of client.events('/api/jobs/42/progress')) {
  if (event.type === 'done') break;
  render(JSON.parse(event.data));
}
```

## connect(): events and the connection

`events()` emits only the events. `connect()` emits the connection's ups and downs between them, e.g. to show “reconnecting…”:

| Message | When |
| --- | --- |
| `{ type: 'open', response }` | A connection was accepted; `response` is the `Response` |
| `{ type: 'event', event }` | An event arrived |
| `{ type: 'reconnecting', delay, error? }` | The connection ended; the next one starts after `delay` ms. `error` is why it failed, none when the server ended it |

```ts
client.connect('/api/events').subscribe(message => {
  switch (message.type) {
    case 'open': return status.set('live');
    case 'event': return feed.add(message.event);
    case 'reconnecting': return status.set(`reconnecting in ${message.delay} ms`);
  }
});
```

## Live demo

The lab frame below is a separate document on this docs remote's origin. It runs a real `SseClient`. Its Service Worker plays the server, so the demo works on a static site. Each run calls `connect()`. The timeline shows what the client emitted on the left, and what the server received and wrote on the right. Raw bytes show their line ends as `↵`.

<!-- demo: streams -->

“Stop” unsubscribes: the request is aborted and the server sees it go. The POST run sends a JSON body, which `EventSource` cannot do. With `reconnect: false` its stream completes when the server ends the response.
