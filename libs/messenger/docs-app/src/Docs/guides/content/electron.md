## A page and the main process

A window's page and the main process of an Electron app are the two sides. Each can be a client, a host, or both with `ElectronMessageService`. In the main process you name the window to talk to; in the page there is nothing to name, like inside a worker.

The page has no access to Electron, so the window's preload script opens one narrow way between them.

```mermaid
flowchart LR
  subgraph window["Window"]
    page["Page<br/>new App()"]
    preload["Preload script<br/>exposeMessenger()"]
    page <-- "contextBridge" --> preload
  end
  main["Main process<br/>new App({ window, origin })"]
  preload <-- "MessagePort" --> main
```

## The preload script

```ts
import { exposeMessenger } from '@telperion/messenger/electron/preload';

exposeMessenger();
```

It works with Electron's defaults, a sandboxed preload script and context isolation. A sandboxed script cannot load files, so bundle it into one file and leave `electron` out of the bundle (`external: ['electron']` in esbuild).

## The main process

```ts
import { ElectronMessageService, Listen, Request } from '@telperion/messenger/electron';

class App extends ElectronMessageService {
  @Request('theme', { single: true })
  theme(): Promise<string> {
    return null!;
  }

  @Listen('read')
  read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
    return readRange(range);
  }
}

const window = new BrowserWindow({ webPreferences: { preload } });
const app = new App({ window, origin: 'app://my-app' });

window.loadURL('app://my-app/');
```

Create it before the window loads the page: a page that connects while nothing in the main process has opened the channel is not heard. An app with several windows makes one per window.

## The page

```ts
import { ElectronMessageService, Listen, Request } from '@telperion/messenger/electron';

class App extends ElectronMessageService {
  @Request('read', { single: true })
  read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
    return null!;
  }

  @Listen('theme')
  theme(): string {
    return document.documentElement.dataset.theme ?? 'light';
  }
}

const app = new App();
```

An app that also runs in a browser asks first: `ElectronMessageClient.isExposed()` is `false` there.

## The origin

A window can come to show another site, after a link or a redirect, and its preload script runs there too. So the main process names the `origin` of its own page, and it is compared as a whole. A page of another origin, and a frame inside a page, gets an error for every request it sends, and neither requests nor events.

A page of the right origin may still send anything, for example after a script injection. Check the bodies in the handlers, and never take a path from the page.

## When the page comes and goes

```mermaid
sequenceDiagram
  participant M as Main process
  participant P as Page
  Note over M: theme() waits, no page yet
  P->>M: connects with a MessagePort
  M->>P: { path: "theme", id }
  P-->>M: { id, body, completed: false }
  P-->>M: { id, completed: true }
  M->>P: { path: "theme", id }
  Note over M,P: the page is reloaded, closed or crashes
  Note over M: the request fails
```

| In the main process | What happens |
| --- | --- |
| A request while there is no page | It waits for the next page |
| A request the page did not answer before it went away | It fails, and is not sent again: the page may have done the work |
| Any request once the window is closed | It fails |
| An event while there is no page | It is dropped |
| A handler still answering a page that went away | It is stopped |

A request waits as long as the window is open. Use RxJS's `timeout` when that is too long.

## Several channels, several objects

Clients, hosts and services of one side share the channel. A request that none of them listens to fails with `Nothing listens on "…"`, instead of staying unanswered as on the other transports. So create the hosts at the start, before a request can arrive.

For parts that should not share one, give the channel a name:

```ts
exposeMessenger('updates'); // preload script
new Updates({ window, origin: 'app://my-app', name: 'updates' }); // main process
new Updates({ name: 'updates' }); // page
```

## Large data

Bodies are copied with the structured clone algorithm: a `Uint8Array`, a `Date` or a `Map` arrives as one, a function does not. A body or an answer that cannot be copied fails the request.

A stream of answers has no backpressure: the host sends as fast as the handler emits, however slowly the other side reads, and unsubscribing does not stop the handler. Move a large file one piece per request instead, so the next piece is read only when the page asks for it.

```ts
async function* chunks(app: App, id: string, size: number, length = 1024 * 1024) {
  for (let from = 0; from < size; from += length) {
    yield await app.read({ id, from, length });
  }
}
```

`asyncIterableToReadableStream(chunks(app, id, size))` from `@telperion/js-utils/async-iterator` makes a `ReadableStream` of it that reads on demand.

## Without a demo here

A web page has no Electron main process, so this transport has no live demo. The [worker demo](./worker) shows the same request and response flow.
