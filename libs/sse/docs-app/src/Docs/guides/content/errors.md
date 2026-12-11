## Refused or broken

The client tells two kinds of failure apart:

- **A refused response.** The status is not OK, or the content type is not `text/event-stream`. The error is an `SseResponseError` with the `status` and the unread `Response`. By default the stream errors right away, as `EventSource` gives up.
- **A failed connection.** A network error, or a body that breaks off. By default the client reconnects.

```ts
import { SseResponseError } from '@telperion/sse';

client.events('/api/feed').subscribe({
  error: async error => {
    if (error instanceof SseResponseError) {
      const problem = await error.response.json();
      show(`${error.status}: ${problem.message}`);
    }
  },
});
```

## How a stream ends

| Reconnection | The server ends the response | A connection fails |
| --- | --- | --- |
| on (default) | the next connection starts | reconnects while `when` allows it and `count` lasts, then errors |
| `reconnect: false` | the stream completes | the stream errors |

Unsubscribing, or leaving a `for await` loop, aborts the request; nothing is emitted after that.

## Reacting to the connection state

`connect()` reports each failure the client recovers from as a `reconnecting` message with the `error`, so a UI can say what happened without ending the stream:

```ts
client.connect('/api/feed').pipe(
  filter(message => message.type === 'reconnecting' && message.error !== undefined),
).subscribe(({ error }) => console.warn('Lost the feed, retrying', error));
```

`state()` (and `SseClient.foldState()`) ends with a last state whose status is `closed` when no connection follows: `{ type: 'closed' }` when the server ended the stream with `reconnect: false`, `{ type: 'closed', error }` when it failed past reconnection. The state stream then completes or errors as the stream does, so a view that only shows the state drops the error after it:

```ts
client.state('/api/feed').pipe(catchError(() => EMPTY)).subscribe(({ status }) => {
  // …, then { type: 'closed', error }: show "closed"
});
```

The [reconnection guide](./reconnection) has a live demo of refused and broken connections.
