## Like EventSource, but yours to tune

When the server ends a connection, the client opens the next one, as `EventSource` does. When a connection fails (a network error, a refused response, a broken body), it reconnects only while `when` allows it. Every reconnection sends the last event ID seen as `Last-Event-ID`, so the server can go on from there.

```mermaid
flowchart LR
  open["connect"] --> stream["events…"]
  stream -- "server ends it" --> wait["wait delay(0, retry)"]
  stream -- "fails" --> check{"when(error)<br/>and count left?"}
  check -- "yes" --> wait2["wait delay(failures, retry)"]
  check -- "no" --> error["stream errors"]
  wait --> open
  wait2 --> open
```

## Options

Set them on the client for all its streams, or per stream with the `reconnect` option.

| Option | Default | What it does |
| --- | --- | --- |
| `retry` | 3 seconds | The reconnection time until the server sends a `retry` field |
| `delay(failures, retry)` | `retry`, doubling per failure in a row, up to 30 s | Milliseconds before the next connection; `failures` is `0` after a connection the server ended |
| `when(error)` | anything but `SseResponseError` | Whether a failure may heal; otherwise the stream errors |
| `count` | `Infinity` | Failures in a row before the stream errors; a connection that opens resets it |

```ts
import { SseClient, SseResponseError } from '@telperion/sse';

const client = new SseClient({
  reconnect: {
    when: error => !(error instanceof SseResponseError) || error.status >= 500,
    count: 10,
  },
});

// This stream never reconnects
client.events('/api/report', { reconnect: false });
```

## Resuming

`lastEventId` resumes after a given event on the first connection, e.g. one you stored before a page reload. Later connections send the last ID the stream has seen.

```ts
client.events('/api/feed', { lastEventId: localStorage.getItem('feed-id') });
```

Events carry the ID over: an event without an `id` field has the ID of the last one that had it.

## Live demo

Run each scenario and watch the `Last-Event-ID` header the server receives, the delay of each `reconnecting` message, and how the stream ends.

<!-- demo: reconnection -->

- **resume**: the server ends the response after three events; the next request asks for what comes after the last one.
- **drop**: the half-written event is never emitted, and the client resumes after the last complete one.
- **retry**: the server's `retry` field sets the delay of the next reconnection.
- **unavailable**: `when` lets 503 heal, so the client backs off (500, 1000, 2000 ms) until `count` runs out and the stream errors.
