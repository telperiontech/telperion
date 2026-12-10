## Live demo

The lab frame below starts a dedicated worker. When you press a button, the page asks the frame to send the request; the frame is the client and the worker is the host. The wire log shows the frame's side and the worker's side.

<!-- demo: worker -->

## The main thread

Give the client, host or service on the main thread the `Worker`. Inside the worker, create them without one: they use the worker's own `postMessage` and `message` event.

```ts
import { Request, WorkerMessageClient } from '@telperion/messenger/worker';
import type { Observable } from 'rxjs';

class Thumbnails extends WorkerMessageClient {
  @Request('resize')
  resize(image: ImageBitmap): Observable<ImageBitmap> {
    return null!;
  }
}

const thumbnails = new Thumbnails(new Worker(new URL('./thumbnails.worker.ts', import.meta.url)));
```

## The worker

```ts
import { Listen, WorkerMessageHost } from '@telperion/messenger/worker';

class ThumbnailWorker extends WorkerMessageHost {
  @Listen('resize')
  resize(image: ImageBitmap): Promise<ImageBitmap> {
    return createImageBitmap(image, { resizeWidth: 160 });
  }
}

new ThumbnailWorker();
```

```mermaid
sequenceDiagram
  participant M as Main thread (Thumbnails, with the Worker)
  participant W as Worker (ThumbnailWorker, without one)
  M->>W: worker.postMessage({ path: "resize", body: image, id })
  Note over W: @Listen('resize') returns a Promise
  W-->>M: postMessage({ id, body: thumbnail, completed: false })
  W-->>M: postMessage({ id, completed: true })
```

Bodies are copied with the structured clone algorithm, like any `postMessage`.

## Creating the worker later

Instead of a `Worker`, pass a `Promise` of one, or a function returning either; the function is called right away, and requests wait for the `Promise`. Or create the client without one and call `initialize` once the worker exists; send requests only after that, since a main-thread client without a worker has nowhere to post them.

```ts
const thumbnails = new Thumbnails();

thumbnails.initialize(() => new Worker(new URL('./thumbnails.worker.ts', import.meta.url)));
```

```mermaid
sequenceDiagram
  participant App as Main thread
  participant C as Thumbnails
  participant W as Worker
  App->>C: new Thumbnails(workerPromise)
  App->>C: thumbnails.resize(image)
  Note over C: the request waits for workerPromise
  Note over W: the worker is created, workerPromise resolves
  C->>W: { path: "resize", body: image, id }
  W-->>C: responses
```

`initialize` also switches to another worker, for example to replace one that failed. The old worker's listener is removed first.

## Both directions

`WorkerMessageService` is a client and a host in one, on either side: the worker can ask the main thread too, e.g. to report progress.

```mermaid
sequenceDiagram
  participant M as Main thread (WorkerMessageService)
  participant W as Worker (WorkerMessageService)
  M->>W: { path: "processData", body: rows, id: "m1" }
  W->>M: { path: "progress", body: 50, id: "w1" }
  M-->>W: responses to w1
  W-->>M: { id: "m1", body: result, completed: false }
  W-->>M: { id: "m1", completed: true }
```

Requests and responses share one `message` event: a host only picks up messages with a `path` it listens to, and a client only the responses with the `id`s it sent.
