## Clients, hosts and paths

Every transport has the same three classes:

- A **client** (`IframeMessageClient`, `WorkerMessageClient`, …) sends requests. Each request is a method stub decorated with `@Request(path)`.
- A **host** (`IframeMessageHost`, `WorkerMessageHost`, …) answers them. Each answer is a method decorated with `@Listen(path)`.
- A **service** (`IframeMessageService`, …) is both at once, for contexts that send and answer.

The `path` works like the route of an HTTP endpoint: a request on `greeting` reaches every `@Listen('greeting')` handler of the hosts on the other side.

```mermaid
flowchart LR
  subgraph frame["Frame"]
    client["Greeter: client<br/>@Request('greeting')"]
  end
  subgraph parent["Parent window"]
    host["Welcome: host<br/>@Listen('greeting')"]
  end
  client -- "request: path, body, id" --> host
  host -. "responses: id, body, completed" .-> client
```

```ts
import { IframeMessageClient, IframeMessageHost, Listen, Request } from '@telperion/messenger/iframe';
import { Observable, of } from 'rxjs';

// In the frame
class Greeter extends IframeMessageClient {
  @Request('greeting')
  greet(name: string): Observable<string> {
    return null!; // the decorator replaces the body
  }
}

// In the parent window
class Welcome extends IframeMessageHost {
  @Listen('greeting')
  greeting({ data }: { data: string }): Observable<string> {
    return of(`Hello ${data}!`);
  }
}
```

## What travels

A call sends one message with the `path`, the argument as `body` and a fresh `id`. The host answers with any number of responses carrying the same `id`: values, then a completion or an error. The client matches responses to its call by that `id`, so many requests can be in flight on one channel.

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Host
  C->>H: { path: "countdown", body: 3, id: "a" }
  Note over H: @Listen('countdown') returns an Observable
  loop each value
    H-->>C: { id: "a", body: 3, completed: false }
  end
  alt the Observable completes
    H-->>C: { id: "a", completed: true }
  else the Observable errors
    H-->>C: { id: "a", completed: true, error }
  end
  Note over C: the request is over
```

Responses of different requests may interleave; each finds its call by `id`.

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Host
  C->>H: { path: "countdown", body: 2, id: "a" }
  C->>H: { path: "greeting", body: "Ada", id: "b" }
  H-->>C: { id: "a", body: 2, completed: false }
  H-->>C: { id: "b", body: "Hello Ada!", completed: false }
  H-->>C: { id: "b", completed: true }
  H-->>C: { id: "a", body: 1, completed: false }
  H-->>C: { id: "a", completed: true }
```

A handler may return a plain value, a `Promise` or an `Observable`; the host turns each into responses the same way. An `Observable` can answer with a stream of values, an error, or nothing at all.

```mermaid
flowchart LR
  handler["@Listen handler returns"] --> value["a plain value"]
  handler --> promise["a Promise"]
  handler --> observable["an Observable"]
  value --> valueOut["one value, then completed"]
  promise -- "resolves" --> resolved["one value, then completed"]
  promise -- "rejects" --> rejected["error"]
  observable -- "each next" --> next["one value per next"]
  observable -- "complete" --> completed["completed"]
  observable -- "error" --> failed["error"]
```

An error response also completes the request.

## Transports

| Transport | Import | Between |
| --- | --- | --- |
| Iframe | `@telperion/messenger/iframe` | A window and the frames it embeds, also across origins |
| Web Worker | `@telperion/messenger/worker` | The main thread and a dedicated worker |
| Broadcast Channel | `@telperion/messenger/broadcast` | Tabs, windows and frames of one origin |
| WebRTC | `@telperion/messenger/rtc` | Two peers of an `RTCPeerConnection` |
| Chrome extension | `@telperion/messenger/chrome` | Content scripts and the background of an extension |
| Electron | `@telperion/messenger/electron` | A window's page and the main process of an Electron app |

Every transport module also exports `Request` and `Listen`, so one import line is enough. The pages of this guide show each transport; the iframe and worker pages send real requests you can watch on the wire.
