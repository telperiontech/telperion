## One channel, every context of the origin

A `BroadcastChannel` reaches every tab, window, frame and worker of the same origin that opened a channel of the same name. Messenger's broadcast classes use it as their transport: a request reaches every host on the channel, in every context.

```mermaid
flowchart LR
  client["Tab 1<br/>client"] -- "postMessage" --> channel(("BroadcastChannel<br/>'my-app:session'"))
  channel --> tab2["Tab 2<br/>host"]
  channel --> tab3["Tab 3<br/>host"]
  channel --> worker["A worker of the origin<br/>host"]
```

```ts
import { BroadcastMessageService, Listen, Request } from '@telperion/messenger/broadcast';
import { Observable } from 'rxjs';

class Session extends BroadcastMessageService {
  @Request('signed-out')
  announceSignOut(): Observable<void> {
    return null!;
  }

  @Listen('signed-out')
  signedOut(): void {
    location.assign('/sign-in');
  }
}

const session = new Session('my-app:session');

session.announceSignOut().subscribe();
```

A service's client and host each open their own `BroadcastChannel`, so the service's own host hears its requests too: here the tab that announces the sign-out is redirected as well.

The channel name defaults to `MESSENGER_DEFAULT_CHANNEL`. Give your app its own, so libraries using messenger do not hear each other.

## Several hosts, one request

A `BroadcastChannel` does not deliver a message to the object that posted it, but it reaches every other object on the channel, so every host answers, with the request's `id`: the hosts of other tabs and, for a service, its own. The client reads those answers until the **first completion**: a handler that returns one value completes right after it, so a request usually ends with the answer of the fastest host, and later answers are dropped.

```mermaid
sequenceDiagram
  participant T1 as Tab 1 (client)
  participant T2 as Tab 2 (host)
  participant T3 as Tab 3 (host)
  par one postMessage reaches every host
    T1->>T2: { path: "presence", id }
  and
    T1->>T3: { path: "presence", id }
  end
  T2-->>T1: { id, body: "tab 2", completed: false }
  T2-->>T1: { id, completed: true }
  Note over T1,T2: the first completion ends the request
  T3-->>T1: { id, body: "tab 3", completed: false }
  Note over T1: dropped
```

Plan for one answer from any host. With no host on the channel, nothing answers and the request never completes. `{ single: true }` takes the first answer.

## Without a demo here

This site's live demos run inside a frame on the docs remote's own origin, so that nothing they do reaches the shell or other pages. A broadcast demo needs two contexts of that origin; it is planned for a later version of these docs.
