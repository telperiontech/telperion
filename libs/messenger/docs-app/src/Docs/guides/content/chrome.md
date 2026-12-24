## Content scripts and the background

In an extension, content scripts, popups and offscreen documents are clients and the background (service worker) is the host. They talk over `chrome.runtime` ports: each client connects to a port named after the connection, and the host listens for ports of that name.

```mermaid
flowchart LR
  subgraph tab12["Tab 12"]
    page12["Content script<br/>Page client"]
  end
  subgraph tab31["Tab 31"]
    page31["Content script<br/>Page client"]
  end
  background["Background (service worker)<br/>Background host"]
  popup["Popup or offscreen document<br/>(no tab)"]
  page12 -- "port 'my-extension'" --> background
  page31 -- "port 'my-extension'" --> background
  popup -- "port 'my-extension'" --> background
```

```mermaid
sequenceDiagram
  participant C as Content script (tab 12)
  participant B as Background
  C->>B: chrome.runtime.connect({ name: "my-extension" })
  C->>B: { path: "fetchData", body: query, id }
  Note over B: keeps the port under a key of its own
  B-->>C: { id, body: result, completed: false }
  B-->>C: { id, completed: true }
  Note over C,B: the tab closes, its port disconnects
  Note over C,B: the background forgets the port and stops its open handlers
```

## The content script

```ts
import { ChromeMessageClient, Request } from '@telperion/messenger/chrome';
import { Observable } from 'rxjs';

class Page extends ChromeMessageClient {
  @Request('fetchData')
  fetchData(query: string): Observable<Result> {
    return null!;
  }
}

const background = new Page('my-extension');
```

Clients of one connection name share one port in each context.

## The background

```ts
import { ChromeMessageHost, Listen } from '@telperion/messenger/chrome';

class Background extends ChromeMessageHost {
  @Listen('fetchData')
  fetchData(query: string): Promise<Result> {
    return fetch(`https://api.example.com/search?q=${encodeURIComponent(query)}`).then((response) => response.json());
  }
}

new Background('my-extension');
```

The host keeps every connected port under a key of its own (`crypto.randomUUID()`), so it answers contexts without a tab (a popup, an offscreen document) and two frames of one tab separately. When a port disconnects, the host forgets it and stops the handlers still answering it. Clients create their request ids with `crypto.randomUUID()` too. The connection name defaults to `MESSENGER_DEFAULT_CONNECTION`.

## Bodies are JSON

Chrome sends extension messages as JSON. Bodies and responses must survive `JSON.stringify`: no `Date` objects, `Map`s or class instances, and an `Error` arrives as an empty object (`{}`).

## Without a demo here

A web page cannot open `chrome.runtime` ports, so this transport has no live demo. The [iframe demo](./iframe) shows the same request and response flow.
