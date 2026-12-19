## Live demo

This page is the client. The lab frame below is a separate document on this docs remote's own origin, and hosts the requests. Each button sends one request over `window.postMessage`; the wire log lists what the page sent and saw, and what the frame received and answered.

<!-- demo: iframe -->

The frame's host has no target frame, so its listeners receive `{ data, sender }`: look at the `received` rows.

## Channels

Both ends name a channel. Messages of other channels are ignored, so several clients and hosts can share one window. Without a name, both use `MessengerIframeChannelDefault`.

```ts
const client = new AuthClient('auth');
const host = new AuthHost('auth');
```

```mermaid
flowchart LR
  subgraph frame["Frame window"]
    client["AuthClient<br/>channel 'auth'"]
  end
  subgraph parent["Parent window"]
    auth["AuthHost<br/>channel 'auth'"]
    payments["PaymentsHost<br/>channel 'payments'"]
  end
  client -- "postMessage" --> auth
  client -. "same message: another channel, ignored" .-> payments
```

## Inside the frame

A client created without a frame posts its requests to the parent window.

```ts
import { IframeMessageClient, Request } from '@telperion/messenger/iframe';

class SignInFrame extends IframeMessageClient {
  @Request('sign-in/done', { single: true })
  done(result: SignInResult): Promise<boolean> {
    return null!;
  }
}

const parent = new SignInFrame('auth');
```

## In the parent window

Give the parent's client or host the frame to talk to: the element, a `Promise` of it, or a function returning either.

```ts
import { IframeMessageHost, Listen, type UpcomingMessage } from '@telperion/messenger/iframe';

class SignInHost extends IframeMessageHost {
  @Listen('sign-in/done')
  done(result: SignInResult): boolean {
    return session.start(result);
  }
}

const frame = document.querySelector<HTMLIFrameElement>('#sign-in')!;
const host = new SignInHost('auth', frame);
```

A host **without** a frame answers every window that posts on its channel. Its listeners then receive an `UpcomingMessage`: the body as `data` and the posting window as `sender`.

```ts
class AnyFrameHost extends IframeMessageHost {
  @Listen('ping')
  ping({ data, sender }: UpcomingMessage<string>): string {
    return `pong: ${data}`;
  }
}
```

Each frame numbers its requests on its own, so two frames can send the same `id`. The host keeps them apart by the posting window, and answers each window only with its own responses. It remembers a request's window only while the request runs: the route is forgotten when the request completes, and a request whose window has closed (its frame was removed) is stopped at its next response, so a long-lived host does not keep closed windows.

```mermaid
sequenceDiagram
  participant F1 as Frame 1
  participant F2 as Frame 2
  participant P as Parent (host without a frame)
  F1->>P: { path: "ping", body: "a", id: "1" }
  Note over F2,P: listener gets { data: "a", sender: frame 1's window }
  F2->>P: { path: "ping", body: "b", id: "1" }
  Note over F2,P: same id, another window: a separate request
  P-->>F1: { id: "1", body: "pong: a", completed: false }
  P-->>F2: { id: "1", body: "pong: b", completed: false }
  P-->>F1: { id: "1", completed: true }
  P-->>F2: { id: "1", completed: true }
```

Messages are posted with the target origin `*`, and a host without a frame accepts any sender. When a frame of another origin can talk to you, check `sender` or give the host its frame.

## Changing the frame

`initialize(frame)` points a client or host at another frame, for example after the old one was replaced.

```ts
host.initialize(document.querySelector<HTMLIFrameElement>('#sign-in')!);
```

```mermaid
sequenceDiagram
  participant Old as Old frame
  participant H as Host in the parent
  participant New as New frame
  Old->>H: request
  H-->>Old: responses
  Note over Old,New: host.initialize(newFrame)<br/>stops listening to the old frame, then listens to the new one
  Old-xH: request: ignored
  New->>H: request
  H-->>New: responses
```

## Both directions

`IframeMessageService` is a client and a host on the same channel and frame: decorate both `@Request` stubs and `@Listen` handlers in one class.
