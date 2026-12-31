# @telperion/messenger

[![npm](https://img.shields.io/npm/v/@telperion/messenger.svg)](https://www.npmjs.com/package/@telperion/messenger)
[![npm](https://img.shields.io/npm/dw/@telperion/messenger.svg)](https://www.npmjs.com/package/@telperion/messenger)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=messenger)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=messenger)
[![TypeScript](https://badges.frapsoft.com/typescript/version/typescript-next.svg?v=101)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Javascript messaging library for cross-context communication

**Part of the [Telperion](https://github.com/telperiontech/telperion) monorepo**

**Documentation:** [open-source.telperion.tr/messenger](https://open-source.telperion.tr/messenger): guides with detailed diagrams and live demos, and the API reference.

**Try it:** [open the example in StackBlitz](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/messenger/example?file=src/main.ts): a web worker called like a class.

## Installation

```bash
npm install @telperion/messenger
# or
yarn add @telperion/messenger
# or
pnpm add @telperion/messenger
```

## Overview

Messenger provides a unified, decorator-based API for cross-context messaging in JavaScript applications. Built on RxJS, it supports:

- 🖼️ **Iframe Communication** - Parent-child window messaging
- 🧩 **Chrome Extensions** - Content scripts and the background
- 👷 **Web Workers** - Main thread and worker communication
- 📡 **Broadcast Channel** - Tab-to-tab messaging
- 🔗 **WebRTC DataChannel** - Peer-to-peer messaging over RTCDataChannel
- 🖥️ **Electron** - A window's page and the main process

## Core Concepts

### MessageClient & MessageHost

The library uses two main abstractions:

- **`MessageClient`**: Sends requests and receives responses (uses `@Request` decorator)
- **`MessageHost`**: Listens for requests and sends responses (uses `@Listen` decorator)
- **`MessageService`**: Combines both client and host (bidirectional communication)

A request carries a `path`, a `body` and an `id`; the host answers with any number of responses carrying the same `id`, then a completion or an error.

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Host
  C->>H: { path: "countdown", body: 2, id }
  H-->>C: { id, body: 2, completed: false }
  H-->>C: { id, body: 1, completed: false }
  H-->>C: { id, completed: true }
```

More in the [Concepts guide](https://open-source.telperion.tr/messenger/guides/concepts).

### Decorators

- **`@Request(path)`**: Marks a method as a message sender
- **`@Listen(path)`**: Marks a method as a message listener. Listeners belong to the class that declares them: a host answers with its own class's listeners and those of every class it extends, and a subclass's `@Listen` never leaks into its parent or siblings

#### Requests are sent eagerly

A `@Request` method sends its message **when it is called**, not when the returned `Observable` is subscribed. Calling it without subscribing still sends the message, and subscribing twice does not send it twice. Subscribe right away: responses that arrive before the subscription are not replayed.

#### Single-response requests

A request that is answered once can return a `Promise` of the first response instead of an `Observable`, with `{ single: true }`. No `firstValueFrom` is needed at the call site:

```typescript
import { IframeMessageClient, Request } from '@telperion/messenger/iframe';

class SignInFrameClient extends IframeMessageClient {
  @Request('sign-in/done', { single: true })
  done(result: SignInResult): Promise<boolean> {
    return null!; // Implementation handled by decorator
  }
}

const accepted = await client.done({ next: '/home' });
```

The promise:
- resolves with the first response (a `@Listen` handler returning `void` or `Promise<void>` responds with `undefined`),
- rejects with the error the host throws or the transport reports (also when sending fails),
- rejects with rxjs' `EmptyError` when the host completes without responding (e.g. a handler returning `EMPTY`).

TypeScript only accepts `{ single: true }` on methods typed to return a `Promise`. Without the option, `@Request` keeps returning an `Observable` of all responses.

### Events (pub/sub)

A request asks the other side for something and waits for its answer. An event says that something happened: it is
published once, with no reply, and leaves no pending request on either side. A subscriber receives events as an
`Observable`.

- **`@Publish(topic)`**: Marks a method stub that publishes its argument as an event on `topic`
- **`@Subscribe(topic)`**: Marks a method stub that returns an `Observable` of the bodies of the events on `topic`

Events have no direction: a client, a host and a service of every transport can both publish and subscribe.

```typescript
import { BroadcastMessageService, Publish, Subscribe } from '@telperion/messenger/broadcast';
import { Observable } from 'rxjs';

class StatsChannel extends BroadcastMessageService {
  @Publish('stats')
  publishStats(delta: StatsDelta): void {}

  @Subscribe('stats')
  stats(): Observable<StatsDelta> {
    return null!; // Implementation handled by decorator
  }
}

// In a worker
new StatsChannel('stats').publishStats({ bytes: 512 });

// In every tab
new StatsChannel('stats').stats().subscribe(delta => console.log(delta.bytes));
```

```mermaid
sequenceDiagram
  participant P as Publisher
  participant A as Subscriber A
  participant B as Subscriber B
  P-)A: { topic: "stats", body, publisher }
  P-)B: { topic: "stats", body, publisher }
```

What to expect:

- **No delivery guarantee and no acknowledgement.** An event that finds no subscriber is gone. Publishing returns nothing.
- **No replay.** A `@Subscribe` stream is hot: it emits the events that arrive after the subscription. Use `shareReplay` to keep the latest one.
- **No echo.** An object never receives its own events. Other objects in the same context do (another service on the same `BroadcastChannel`, say).
- **No end.** A `@Subscribe` stream neither completes nor errors; it ends when it is unsubscribed. An error thrown in one subscriber stays with that subscriber.
- **Sending waits, then drops.** An event waits until the transport is ready (the worker or frame resolved, the data channel open), and is dropped without an error if the transport is closed by then.
- **Subscribing is free.** It writes nothing to the transport, so a publisher that goes away (a browser stopping an idle worker) loses nothing: it publishes again when it is back.

Events need `crypto.getRandomValues`, for the random id that keeps an object's own events out. Browsers, workers, Electron and Node.js 19+ have it; a React Native runtime may need a polyfill. Without it, publishing throws and a `@Subscribe` stream errors at the first event of its topic. Creating the object needs no `crypto`, and neither do requests over WebRTC.

Where an event goes:

| Transport | A published event goes to | A subscriber receives events from |
|---|---|---|
| Broadcast | every other object on the channel | every other object on the channel |
| Worker | the worker given, or the main thread from inside a worker | the same worker, or the main thread |
| Iframe | the target frame given, or `window.parent` without one (client and host alike) | the target frame only, or any window without one |
| Chrome client | the extension's host | the host |
| Chrome host | every connected port of its name | any connected port (not relayed to the other ports) |
| Electron | the page of the window given, or the main process from inside a page | the same page, or the main process |
| WebRTC | the peer | the peer |

The design and its reasons: [Pub/sub design](https://github.com/telperiontech/telperion/blob/main/libs/messenger/docs/PUB-SUB.md).

#### Custom transports

`MessageClient` and `MessageHost` both extend `MessageEndpoint`, which declares two abstract members for events. A
transport of your own implements them next to the request members:

- `[EVENTS$]`: an `Observable<EventMessage>` of the events that arrive, with the bare topic. `MessageEndpoint.eventsOf(messages$)` picks the events out of every message the transport receives.
- `[PUBLISH](event: EventMessage)`: sends an event; it may return a `Promise`, and a failure is dropped.

## Usage

### Iframe Communication

Send and receive messages between iframes and parent windows.

```mermaid
sequenceDiagram
  participant F as Iframe (client)
  participant P as Parent window (host)
  F->>P: window.parent.postMessage({ path: "greeting", body: "John", id })
  P-->>F: { id, body: "Hello John!", completed: false }
  P-->>F: { id, completed: true }
```

Channels, hosts without a frame and a live demo: [Iframes guide](https://open-source.telperion.tr/messenger/guides/iframe).

#### Client-Only (Iframe)

```typescript
import { IframeMessageClient, Request } from '@telperion/messenger/iframe';
import { Observable } from 'rxjs';

class IframeClient extends IframeMessageClient {
  @Request('greeting')
  sayHello(name: string): Observable<string> {
    return null!; // Implementation handled by decorator
  }
}

// Default: sends messages to parent window
const client = new IframeClient();

// Optional: specify channel name
const clientWithChannel = new IframeClient('my-channel');

// Optional: target specific iframe (from parent window)
const iframe = document.querySelector('iframe');
const clientToIframe = new IframeClient('my-channel', iframe);

// Optional: use a function to get iframe dynamically
const clientWithDynamicIframe = new IframeClient('my-channel', () => 
  document.querySelector('iframe#dynamic')
);

client.sayHello('John').subscribe(response => {
  console.log(response); // 'Hello John!'
});
```

#### Host-Only (Parent Window)

```typescript
import { IframeMessageHost, Listen, UpcomingMessage } from '@telperion/messenger/iframe';
import { of } from 'rxjs';

class ParentHost extends IframeMessageHost {
  @Listen('greeting')
  handleGreeting({ data }: UpcomingMessage<string>): Observable<string> {
    return of(`Hello ${data}!`);
  }
}

// Default: listens to all iframes
const host = new ParentHost();

// Optional: specify channel name
const hostWithChannel = new ParentHost('my-channel');

// Optional: listen only to specific iframe
const iframe = document.querySelector('iframe');
const hostForSpecificIframe = new ParentHost('my-channel', iframe);

// Optional: use a function to get iframe dynamically
const hostWithDynamicIframe = new ParentHost('my-channel', () => 
  document.querySelector('iframe#dynamic')
);
```

#### Bidirectional Communication (MessageService)

```typescript
import { IframeMessageService, Request, Listen } from '@telperion/messenger/iframe';
import { of, Observable } from 'rxjs';

class IframeBidirectional extends IframeMessageService {
  // Send messages
  @Request('getData')
  requestData(): Observable<any> {
    return null!;
  }

  // Receive messages
  @Listen('update')
  handleUpdate(data: any): Observable<string> {
    console.log('Received update:', data);
    return of('Update processed');
  }
}

// Default: communicates with parent window
const service = new IframeBidirectional();

// Optional: specify channel name and target frame
const iframe = document.querySelector('iframe');
const serviceWithTarget = new IframeBidirectional('my-channel', iframe);

// From within iframe (communicates with parent)
const iframeService = new IframeBidirectional('my-channel');
```

---

### Chrome Extensions

Communicate between any extension context (content scripts, popups, options pages, offscreen documents) and the background of an extension. The host keeps every connected port under a key of its own, so contexts without a tab are answered too, and two frames of one tab each get their own answers.

```mermaid
sequenceDiagram
  participant C as Content script (client)
  participant B as Background (host)
  C->>B: chrome.runtime.connect({ name })
  C->>B: port.postMessage({ path: "fetchData", body, id })
  B-->>C: { id, body, completed: false }
  B-->>C: { id, completed: true }
```

Ports, tabs and disconnects: [Chrome extensions guide](https://open-source.telperion.tr/messenger/guides/chrome).

#### Content Script

```typescript
import { ChromeMessageClient, Request } from '@telperion/messenger/chrome';
import { Observable } from 'rxjs';

class ContentScript extends ChromeMessageClient {
  @Request('fetchData')
  getData(query: string): Observable<any> {
    return null!;
  }

  @Request('saveSettings')
  saveSettings(settings: object): Observable<boolean> {
    return null!;
  }
}

const contentScript = new ContentScript();

contentScript.getData('user').subscribe(data => {
  console.log('Received:', data);
});
```

#### Background Script

```typescript
import { ChromeMessageHost, Listen } from '@telperion/messenger/chrome';
import { of, Observable } from 'rxjs';

class BackgroundScript extends ChromeMessageHost {
  @Listen('fetchData')
  handleFetchData(query: string): Observable<any> {
    // Fetch from API or storage
    return of({ name: 'John', age: 30 });
  }

  @Listen('saveSettings')
  handleSaveSettings(settings: object): Observable<boolean> {
    // Save to chrome.storage
    return of(true);
  }
}

const background = new BackgroundScript();
```

---

### Electron

Communicate between a window's page and the main process of an Electron app. Name the window in the main process and nothing in the page, as with a worker. The page needs no access to Electron: the main process registers a small preload script that opens the way. Needs Electron 44.10, 45.1 or later.

```mermaid
sequenceDiagram
  participant P as Page
  participant M as Main process
  P->>M: connects with a MessagePort (preload script)
  Note over M: compares the page's origin
  P->>M: { path: "read", body, id }
  M-->>P: { id, body, completed: false }
  M-->>P: { id, completed: true }
```

The origin, reloads, several channels, apps that ship without `node_modules`, and large data: [Electron guide](https://open-source.telperion.tr/messenger/guides/electron).

#### Main Process

```typescript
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

// Before the window loads the page
const app = new App({ window, origin: 'app://my-app' });

await app.theme(); // waits until the page is there
```

#### Page

```typescript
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

The script runs only in pages of the origin given. A request fails when nothing listens on its path, when its body or answer cannot be copied, and when the page goes away before it answers.

---

### Web Workers

Communicate between main thread and web workers.

```mermaid
sequenceDiagram
  participant M as Main thread (client with the Worker)
  participant W as Worker (host without one)
  M->>W: worker.postMessage({ path: "processData", body, id })
  W-->>M: postMessage({ id, body: result, completed: false })
  W-->>M: postMessage({ id, completed: true })
```

Creating the worker later and both directions, with a live demo: [Web Workers guide](https://open-source.telperion.tr/messenger/guides/worker).

#### Main Thread

```typescript
import { WorkerMessageService, Request, Listen } from '@telperion/messenger/worker';
import { of, Observable } from 'rxjs';

class MainThread extends WorkerMessageService {
  @Request('processData')
  sendDataToWorker(data: number[]): Observable<number> {
    return null!;
  }

  @Listen('progress')
  handleProgress(percent: number): Observable<void> {
    console.log(`Progress: ${percent}%`);
    return of(void 0);
  }
}

// Must provide Worker instance in main thread
const worker = new Worker('./worker.js');
const mainService = new MainThread(worker);

mainService.sendDataToWorker([1, 2, 3, 4, 5]).subscribe(result => {
  console.log('Worker result:', result);
});
```

##### Flexible Worker Initialization

The worker parameter supports multiple initialization patterns for different use cases:

```typescript
// Direct Worker instance
const service1 = new MainThread(new Worker('./worker.js'));

// Promise that resolves to a Worker (for async initialization)
const workerPromise = import('./worker.js').then(m => new Worker(m.default));
const service2 = new MainThread(workerPromise);

// Function that returns a Worker (for lazy initialization)
const service3 = new MainThread(() => new Worker('./worker.js'));

// Function that returns a Promise<Worker> (for async lazy initialization)
const service4 = new MainThread(async () => {
  const module = await import('./worker.js');
  return new Worker(module.default);
});
```

##### Dynamic Worker Management with `initialize()`

The `initialize()` method allows you to switch workers at runtime or re-establish connections:

```typescript
class MainThread extends WorkerMessageService {
  // ... decorators and methods
}

// Start without a worker
const service = new MainThread();

// Later, connect to a worker dynamically
service.initialize(new Worker('./worker.js'));

// Switch to a different worker
service.initialize(new Worker('./different-worker.js'));

// Re-establish connection after worker error
const worker = new Worker('./worker.js');
worker.onerror = (error) => {
  console.error('Worker error, reinitializing...', error);
  service.initialize(new Worker('./worker.js'));
};
service.initialize(worker);

// Conditional worker initialization
function getWorker() {
  return navigator.hardwareConcurrency > 2 
    ? new Worker('./heavy-worker.js')
    : new Worker('./light-worker.js');
}
service.initialize(getWorker);
```

#### Worker Thread

```typescript
import { WorkerMessageService, Request, Listen } from '@telperion/messenger/worker';
import { of, Observable } from 'rxjs';

class WorkerThread extends WorkerMessageService {
  @Listen('processData')
  handleProcessData(data: number[]): Observable<number> {
    // Heavy computation
    const result = data.reduce((sum, n) => sum + n, 0);
    return of(result);
  }

  @Request('progress')
  reportProgress(percent: number): Observable<void> {
    return null!;
  }
}

// Inside worker: no argument needed (uses self)
const workerService = new WorkerThread();
```

---

### Broadcast Channel

Communicate between different tabs/windows of the same origin.

A request reaches every host on the channel in the other contexts; the first host to complete ends it.

```mermaid
flowchart LR
  client["Tab 1: client"] -- "postMessage" --> channel(("BroadcastChannel"))
  channel --> tab2["Tab 2: host"]
  channel --> tab3["Tab 3: host"]
```

Several hosts and channel names: [Broadcast Channel guide](https://open-source.telperion.tr/messenger/guides/broadcast).

#### Tab 1

```typescript
import { BroadcastMessageService, Request, Listen } from '@telperion/messenger/broadcast';
import { of, Observable } from 'rxjs';

class Tab1 extends BroadcastMessageService {
  @Request('sync')
  requestSync(data: any): Observable<string> {
    return null!;
  }

  @Listen('notification')
  handleNotification(message: string): Observable<void> {
    console.log('Notification:', message);
    return of(void 0);
  }
}

const tab1 = new Tab1('my-app-channel');

tab1.requestSync({ user: 'John' }).subscribe(response => {
  console.log(response); // 'Sync completed'
});
```

#### Tab 2

```typescript
import { BroadcastMessageService, Request, Listen } from '@telperion/messenger/broadcast';
import { of, Observable } from 'rxjs';

class Tab2 extends BroadcastMessageService {
  @Listen('sync')
  handleSync(data: any): Observable<string> {
    console.log('Syncing data:', data);
    return of('Sync completed');
  }

  @Request('notification')
  sendNotification(message: string): Observable<void> {
    return null!;
  }
}

const tab2 = new Tab2('my-app-channel');
```

---

### WebRTC (RTCDataChannel)

Communicate between peers over a negotiated RTCDataChannel. Both sides create the channel with the same name and a deterministic ID derived via FNV-1a hash, so there is no offer/answer asymmetry for the data channel itself — you only need to provide the `RTCPeerConnection`.

```mermaid
sequenceDiagram
  participant A as Peer A (client)
  participant B as Peer B (host)
  Note over A,B: both create the negotiated channel "game-events" with the same id
  A->>B: JSON { type: "request", path: "move", body: [3, 4], id }
  B-->>A: JSON { type: "response", id, body: true, completed: false }
  B-->>A: JSON { type: "response", id, completed: true }
```

Channel ids, lifecycle and closing: [WebRTC guide](https://open-source.telperion.tr/messenger/guides/rtc).

#### Peer A (Client)

```typescript
import { RTCMessageClient, Request } from '@telperion/messenger/rtc';
import { Observable } from 'rxjs';

class PeerA extends RTCMessageClient {
  @Request('move')
  sendMove(position: [number, number]): Observable<boolean> {
    return null!; // Implementation handled by decorator
  }
}

// Provide an RTCPeerConnection
const client = new PeerA(peerConnection);

// Optional: custom channel name
const clientWithChannel = new PeerA(peerConnection, 'game-events');

// Optional: explicit negotiated channel ID (overrides hash-derived default)
const clientWithId = new PeerA(peerConnection, 'game-events', 42);

client.sendMove([3, 4]).subscribe(ok => {
  console.log('Move accepted:', ok);
});

// Wait for the channel to be created (not necessarily open yet)
await client.created;

// Wait for the channel to be open and ready
await client.ready;
```

#### Peer B (Host)

```typescript
import { RTCMessageHost, Listen } from '@telperion/messenger/rtc';
import { of, Observable } from 'rxjs';

class PeerB extends RTCMessageHost {
  @Listen('move')
  handleMove(position: [number, number]): Observable<boolean> {
    console.log('Move received:', position);
    return of(true);
  }
}

const host = new PeerB(peerConnection);

// Optional: custom channel name (must match the client)
const hostWithChannel = new PeerB(peerConnection, 'game-events');

// Optional: explicit negotiated channel ID (must match the client)
const hostWithId = new PeerB(peerConnection, 'game-events', 42);

// Graceful teardown
host.terminate();
```

#### Bidirectional Communication (MessageService)

```typescript
import { RTCMessageService, Request, Listen } from '@telperion/messenger/rtc';
import { of, Observable } from 'rxjs';

class GamePeer extends RTCMessageService {
  @Request('move')
  sendMove(position: [number, number]): Observable<boolean> {
    return null!;
  }

  @Listen('move')
  handleMove(position: [number, number]): Observable<boolean> {
    console.log('Opponent moved:', position);
    return of(true);
  }
}

// Both peers use the same class with their own RTCPeerConnection
const peer = new GamePeer(peerConnection, 'game-events');
```

##### Flexible Connection Initialization

The connection parameter supports multiple initialization patterns:

```typescript
// Direct RTCPeerConnection instance
const service1 = new GamePeer(peerConnection);

// Promise that resolves to an RTCPeerConnection
const connPromise = establishConnection();
const service2 = new GamePeer(connPromise);

// Factory function (lazy initialization)
const service3 = new GamePeer(() => createPeerConnection());

// Async factory function
const service4 = new GamePeer(async () => {
  const conn = new RTCPeerConnection(config);
  await negotiateOffer(conn);
  return conn;
});
```

##### Dynamic Connection Management with `initialize()`

The `initialize()` method allows you to switch connections at runtime. It waits for the previous channel to be cleaned up (with a 5 s timeout) before establishing the new one:

```typescript
class GamePeer extends RTCMessageService {
  // ... decorators and methods
}

// Start without a connection
const peer = new GamePeer();

// Connect later when RTCPeerConnection is ready
peer.initialize(peerConnection);

// Switch to a different connection (optionally with a new channel ID)
peer.initialize(newPeerConnection, 42);

// Re-establish after ICE failure
peerConnection.oniceconnectionstatechange = () => {
  if (peerConnection.iceConnectionState === 'failed') {
    peer.initialize(createNewConnection());
  }
};

// created and ready promises update after each initialize call
await peer.created; // resolves when the new channel is created
await peer.ready;   // resolves when the new channel is open
```

---

## Advanced Features

### Streaming Responses

Return multiple values over time using RxJS operators:

```typescript
import { Listen } from '@telperion/messenger/iframe';
import { interval } from 'rxjs';
import { map, take } from 'rxjs/operators';

class StreamingHost extends IframeMessageHost {
  @Listen('countdown')
  handleCountdown(start: number): Observable<number> {
    return interval(1000).pipe(
      map(i => start - i),
      take(start + 1)
    );
  }
}
```

The client receives each value as it's emitted:

```typescript
client.countdown(5).subscribe(
  value => console.log(value), // 5, 4, 3, 2, 1, 0
  error => console.error(error),
  () => console.log('Complete!')
);
```

### Error Handling

```typescript
import { Listen } from '@telperion/messenger/iframe';
import { throwError } from 'rxjs';

class ErrorHost extends IframeMessageHost {
  @Listen('riskyOperation')
  handleRiskyOperation(data: any): Observable<any> {
    if (!data.valid) {
      return throwError(() => new Error('Invalid data'));
    }
    return of({ success: true });
  }
}
```

Over Chrome's extension ports and WebRTC messages travel as JSON, so an `Error` arrives as an empty object (`{}`). Throw a plain object there, such as `{ message: 'Invalid data' }`, when the client reads the reason.

### Constructor Parameters

#### Iframe

**`IframeMessageClient` / `IframeMessageHost` / `IframeMessageService`**

```typescript
constructor(channelName?: string, targetFrame?: HTMLIFrameElement | (() => HTMLIFrameElement))
```

- **`channelName`** (optional): Channel identifier for namespacing messages. Default: `'messenger-iframe-message'`
- **`targetFrame`** (optional): Specific iframe to communicate with. Can be:
  - `HTMLIFrameElement`: Direct reference to iframe element
  - `() => HTMLIFrameElement`: Function returning iframe (useful for dynamic iframes)
  - Omit to communicate with parent window (from iframe) or all iframes (from parent)

**Examples:**
```typescript
// From iframe: communicate with parent
const client = new IframeMessageClient();

// From parent: communicate with specific iframe
const iframe = document.querySelector('iframe');
const host = new IframeMessageHost('my-channel', iframe);

// Dynamic iframe reference
const service = new IframeMessageService('my-channel', () => 
  document.querySelector('iframe[data-active="true"]')
);
```

#### Worker

**`WorkerMessageClient` / `WorkerMessageHost` / `WorkerMessageService`**

```typescript
constructor(worker?: Worker)
```

- **`worker`** (optional): Worker instance for main thread communication
  - **In main thread**: Must provide `Worker` instance
  - **In worker thread**: Omit parameter (uses `self` automatically)

**Examples:**
```typescript
// Main thread: must provide worker
const worker = new Worker('./worker.js');
const service = new WorkerMessageService(worker);

// Inside worker: no parameter needed
const service = new WorkerMessageService();
```

#### Broadcast

**`BroadcastMessageClient` / `BroadcastMessageHost` / `BroadcastMessageService`**

```typescript
constructor(channelName?: string)
```

- **`channelName`** (optional): Broadcast channel name. Default: `'messenger-broadcast-message'`

**Example:**
```typescript
const service = new BroadcastMessageService('app-sync-channel');
```

#### Chrome

**`ChromeMessageClient` / `ChromeMessageHost`**

```typescript
constructor(connectionName?: string)
```

- **`connectionName`** (optional): Connection identifier. Default: `'messenger-chrome-message'`

**Example:**
```typescript
const client = new ChromeMessageClient('extension-port');
```

#### Electron

**`ElectronMessageClient` / `ElectronMessageHost` / `ElectronMessageService`**

```typescript
constructor(options?: { window: BrowserWindow, origin: string, name?: string, preload?: false } | { name?: string })
```

- **`window`**: The window to communicate with
  - **In the main process**: Must provide the window, or anything else with `webContents`
  - **In a page**: Omit
- **`origin`**: The origin of the app's page, required with `window`
- **`name`** (optional): Channel name, the same on both sides. Default: `'MessengerElectronChannelDefault'`
- **`preload`** (optional): `false` when the window's own preload script imports `@telperion/messenger/electron/preload`

**Methods:**
- **`ElectronMessageClient.isExposed()`** *(static)* - whether the page can reach a main process: `false` in a browser
- **`terminate()`** *(host/service only)* - stops answering requests

#### WebRTC

**`RTCMessageClient` / `RTCMessageHost` / `RTCMessageService`**

```typescript
constructor(connection?: RTCConnectionArg, channelName?: string, channelId?: number)
```

- **`connection`** (optional): RTCPeerConnection to use for the data channel. Can be:
  - `RTCPeerConnection`: Direct instance
  - `Promise<RTCPeerConnection>`: Async connection
  - `() => RTCPeerConnection | Promise<RTCPeerConnection>`: Factory function
  - Omit to initialize later via `initialize()`
- **`channelName`** (optional): Name for the negotiated data channel. Default: `'MessengerRTCChannelDefault'`. A deterministic channel ID in [0, 1023] is derived from this name via FNV-1a hash.
- **`channelId`** (optional): Explicit negotiated channel ID. Overrides the hash-derived default when provided.

**Properties:**
- **`created`**: `Promise<RTCDataChannel>` — resolves once the channel has been created (may not yet be open)
- **`ready`**: `Promise<RTCDataChannel>` — resolves once the channel is open and ready to transmit
- **`readyState$`**: `Observable<RTCDataChannelState>` — `connecting` until the channel exists, then `open`/`closed` as they happen; replays the current state, follows the channel of each `initialize()` and does not complete

```typescript
// Show the connection, and stop at the first close
peer.readyState$.pipe(takeWhile(state => state !== 'closed', true)).subscribe(state => status.set(state));
```

A request sent on a closed channel fails on its own `Observable`/`Promise`, so senders don't need to wait for `open` first.

**Methods:**
- **`initialize(connection?, channelId?)`** — (re)initializes the data channel; cleans up the previous channel first
- **`terminate()`** *(host/service only)* — closes the data channel and removes event listeners

**Examples:**
```typescript
// Direct connection
const service = new RTCMessageService(peerConnection);

// With custom channel name
const service = new RTCMessageService(peerConnection, 'game-events');

// With explicit channel ID
const service = new RTCMessageService(peerConnection, 'game-events', 42);

// Lazy initialization
const service = new RTCMessageService();
service.initialize(peerConnection);
```

## API Reference

### Classes

- **`MessageEndpoint`** - Base class of clients and hosts: events
- **`MessageClient`** - Base class for message senders
- **`MessageHost`** - Base class for message receivers
- **`IframeMessageClient`** - Iframe client implementation
- **`IframeMessageHost`** - Iframe host implementation
- **`IframeMessageService`** - Bidirectional iframe communication
- **`ChromeMessageClient`** - Chrome extension client
- **`ChromeMessageHost`** - Chrome extension host
- **`ElectronMessageClient`** - Electron client
- **`ElectronMessageHost`** - Electron host
- **`ElectronMessageService`** - Bidirectional Electron communication
- **`WorkerMessageService`** - Bidirectional worker communication
- **`BroadcastMessageClient`** - Broadcast channel client
- **`BroadcastMessageHost`** - Broadcast channel host
- **`BroadcastMessageService`** - Bidirectional broadcast communication
- **`RTCMessageClient`** - WebRTC data channel client
- **`RTCMessageHost`** - WebRTC data channel host
- **`RTCMessageService`** - Bidirectional WebRTC data channel communication

### Decorators

- **`@Request(path: string, options?: RequestOptions)`** - Decorator for sending messages; `{ single: true }` returns a `Promise` of the first response
- **`@Listen(path: string)`** - Decorator for receiving messages
- **`@Publish(topic: string)`** - Decorator for publishing events, with no reply
- **`@Subscribe(topic: string)`** - Decorator for an `Observable` of the events on a topic

### Types

- **`Message`** - Message payload structure
- **`MessageResponse`** - Response payload structure
- **`EventMessage`** - Event payload structure (`topic`, `body`, `publisher`)
- **`RequestOptions`** - Options of `@Request` (`single`)
- **`UpcomingMessage<T>`** - Incoming message with sender info (iframe)

## Requirements

- RxJS 7.x or higher
- TypeScript 4.x or higher (for decorator support)
- Modern browser with ES2015+ support

## Development

### Testing

Messenger uses a modular testing structure with separate configurations for each submodule:

```bash
# Run all tests (all submodules in parallel)
pnpm nx run messenger:test

# Run specific submodule tests
pnpm nx run messenger:test/core          # Core functionality (Node.js)
pnpm nx run messenger:test/worker        # Web Worker tests (Browser)
pnpm nx run messenger:test/chrome        # Chrome extension tests (Browser)
pnpm nx run messenger:test/broadcast     # Broadcast Channel tests (Browser)
pnpm nx run messenger:test/iframe        # Iframe communication tests (Browser)
pnpm nx run messenger:test/rtc           # WebRTC DataChannel tests (Browser)
pnpm nx run messenger:test/electron      # Electron tests (Node.js, with a fake Electron)

# Run all tests with coverage and merge reports
pnpm nx run messenger:test/coverage

# Debug browser tests (visible browser)
pnpm nx run messenger:test/headed
```

For detailed testing documentation, see:
- [TESTING-GUIDE.md](./docs/TESTING-GUIDE.md) - Complete testing guide
- [TEST-COMMANDS.md](./docs/TEST-COMMANDS.md) - Quick command reference
- [TESTING-SETUP-SUMMARY.md](./docs/TESTING-SETUP-SUMMARY.md) - Setup overview

### Building

```bash
# Build the library
pnpm nx build messenger

# Build and watch for changes
pnpm nx build messenger --watch
```

### Contributing

When adding new submodule support:

1. Create submodule directory in `src/`
2. Add test files alongside code: `*.spec.ts`
3. Create submodule's `vitest.config.ts` in the submodule directory
4. Add test target in `project.json`
5. Update main `test` target to include new submodule

See [TESTING-GUIDE.md](./docs/TESTING-GUIDE.md) for details on adding new submodules.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

MIT © [Telperion Technology](https://github.com/telperiontech)
