## A page and the main process

In an Electron app, the page in a window is the client and the main process is the host. The page has no access to Electron, so the window's preload script opens one narrow way: two functions that send and receive messages.

```mermaid
flowchart LR
  subgraph window["Window"]
    page["Page<br/>ElectronMessageClient"]
    preload["Preload script<br/>exposeMessenger('files')"]
    page <-- "contextBridge" --> preload
  end
  main["Main process<br/>ElectronMessageHost"]
  preload <-- "MessagePort" --> main
```

Each part has an import of its own, as each runs in another place:

| Import | Runs in | Has |
| --- | --- | --- |
| `@telperion/messenger/electron` | the page | `ElectronMessageClient`, `Request`, `Publish`, `Subscribe` |
| `@telperion/messenger/electron/preload` | the preload script | `exposeMessenger` |
| `@telperion/messenger/electron/main` | the main process | `ElectronMessageHost`, `Listen`, `Publish`, `Subscribe` |

## The preload script

```ts
import { exposeMessenger } from '@telperion/messenger/electron/preload';

exposeMessenger('files');
```

It works with Electron's defaults, a sandboxed preload script and context isolation. A sandboxed script cannot load files, so bundle it into one file and leave `electron` out of the bundle (`external: ['electron']` in esbuild).

## The page

```ts
import { ElectronMessageClient, Request } from '@telperion/messenger/electron';

class FilesClient extends ElectronMessageClient {
  @Request('read', { single: true })
  read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
    return null!;
  }
}

const files = new FilesClient('files');
```

An app that also runs in a browser asks first: `ElectronMessageClient.isExposed('files')` is `false` there.

## The main process

```ts
import { ElectronMessageHost, Listen } from '@telperion/messenger/electron/main';

class FilesHost extends ElectronMessageHost {
  @Listen('read')
  read(range: { id: string; from: number; length: number }): Promise<Uint8Array> {
    return readRange(range);
  }
}

new FilesHost('files', { accepts: (frame) => frame.origin === 'app://my-app' });
```

Create the host before a window loads the page: the page connects when its preload script runs, and a connection nobody waits for is lost. One host answers every window, so there is one per name; `terminate()` frees the name.

## Which pages may use it

`accepts` is required. It gets the frame of each page that connects, once per page: a reload or a navigation is a new page and a new connection. Compare the whole `origin`. The start of a URL is not enough, as `app://my-app.example` starts with `app://my-app`.

A page that is not accepted gets an error for every request, and no events. The handlers do not run.

An accepted page may still send anything, for example after a script injection. Check the bodies in the handlers, and never take a path from the page.

## Every request ends

```mermaid
sequenceDiagram
  participant P as Page
  participant M as Main process
  P->>M: connects with a MessagePort
  Note over M: accepts(frame)
  P->>M: { path: "read", body, id }
  M-->>P: { id, body, completed: false }
  M-->>P: { id, completed: true }
  P->>M: { path: "unknown", body, id }
  M-->>P: { id, completed: true, error }
  Note over P,M: the page is closed, reloaded or crashes
  Note over M: stops the handlers still answering it
```

A request also fails when nothing listens on its path, when a handler throws, and when its body or its answer cannot be copied.

## Large data

Bodies are copied with the structured clone algorithm: a `Uint8Array`, a `Date` or a `Map` arrives as one, a function or a class instance does not.

A stream of answers has no backpressure: the host sends as fast as the handler emits, however slowly the page reads, and unsubscribing in the page does not stop the handler. Move a large file one piece per request instead, so the next piece is read only when the page asks for it.

```ts
async function* chunks(files: FilesClient, id: string, size: number, length = 1024 * 1024) {
  for (let from = 0; from < size; from += length) {
    yield await files.read({ id, from, length });
  }
}
```

`asyncIterableToReadableStream(chunks(files, id, size))` from `@telperion/js-utils/async-iterator` makes a `ReadableStream` of it that reads on demand.

## Without a demo here

A web page has no Electron main process, so this transport has no live demo. The [iframe demo](./iframe) shows the same request and response flow.
