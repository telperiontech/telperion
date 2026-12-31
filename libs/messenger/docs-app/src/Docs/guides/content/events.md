## Events have no reply

A request asks the other side for something and waits for its answer. An event says that something happened: it is sent once, to whoever is on the channel at that moment, and nobody answers it.

| | `@Request` / `@Listen` | `@Publish` / `@Subscribe` |
|---|---|---|
| Started by | the side that asks | the side something happened on |
| Goes to | the answer goes back to the requester | everyone on the channel |
| Pending state | a subscription and a handler, until completed | none |
| Completion and errors | flow back to the requester | none: no acknowledgement, no delivery guarantee |

Reach for an event when one side reports changes to whoever listens: statistics, a sign-out, a setting that changed. A long-lived streaming `@Listen` lives in the memory of the side that answers it, and is lost without a word when that side goes away (a browser stops an idle worker, a frame reloads). An event leaves no state behind.

## A topic is a pair of stubs

`@Publish(topic)` and `@Subscribe(topic)` decorate method stubs, like `@Request`. The topic and the body's type live in the stub's signature.

```ts
import { BroadcastMessageService, Publish, Subscribe } from '@telperion/messenger/broadcast';
import { Observable } from 'rxjs';

class Stats extends BroadcastMessageService {
  @Publish('stats')
  publishStats(delta: StatsDelta): void {}

  @Subscribe('stats')
  stats(): Observable<StatsDelta> {
    return null!;
  }
}

const stats = new Stats('my-app:stats');

stats.stats().subscribe((delta) => render(delta));
stats.publishStats({ hits: 1 });
```

- Calling a `@Publish` stub sends its argument as the event's body and returns nothing.
- A `@Subscribe` stub returns an `Observable` of the bodies of that topic's events. Subscribing sends nothing.

Events have no direction: a client, a host and a service of every transport can publish and subscribe. Each transport exports both decorators.

```mermaid
sequenceDiagram
  participant A as Tab 1
  participant B as Tab 2
  participant C as Tab 3
  B->>B: stats().subscribe(...)
  C->>C: stats().subscribe(...)
  A->>B: { topic: "stats", body, publisher }
  A->>C: { topic: "stats", body, publisher }
  Note over A: no reply, nothing pending
```

## What a subscriber gets

- **Only what arrives after it subscribed.** The stream is hot and nothing is replayed. A subscriber that needs the latest value keeps it itself, or the publisher publishes it again (for instance when a new tab announces itself with an event of its own).
- **Never its own events.** Every object has a random publisher id that travels with its events, and its subscriptions drop the events that carry it. Other objects in the same context, such as a second service on the same `BroadcastChannel`, do receive them.
- **No end.** The stream neither completes nor errors; it ends when you unsubscribe. An error thrown in one subscriber's `next` stays with that subscriber, and the others keep receiving.

```ts
const latest$ = stats.stats().pipe(shareReplay({ bufferSize: 1, refCount: false }));
```

## Sending waits, then drops

Like a request, an event waits until the transport is ready: the worker or frame promise resolved, the data channel open. If the transport is closed by then, or sending fails, the event is dropped without an error. An event that finds no subscriber is gone too.

## What the runtime needs

The publisher id comes from `crypto.getRandomValues` and is created when an event first needs it. Browsers, workers, Electron and Node.js 19+ have that function; a React Native runtime may need a polyfill. Without it, publishing throws and a subscription errors at the first event of its topic. Creating the object needs no `crypto`, and neither do requests over [WebRTC](./rtc).

## Where an event goes

| Transport | A published event goes to | A subscriber receives events from |
|---|---|---|
| broadcast | every other object on the `BroadcastChannel` | every other object on the channel |
| worker | the worker given, or the main thread from inside a worker | the same worker, or the main thread |
| iframe | the target frame given, or `window.parent` without one | the target frame only, or any window without one |
| chrome client | the extension's host over the port | the host over the port |
| chrome host | every connected port of its name | any connected port; events are not relayed between ports |
| electron | the page of the window given, or the main process from inside a page | the same page, or the main process |
| rtc | the peer on the data channel | the peer on the data channel |

On an iframe, a host without a target frame publishes to `window.parent`, as a client does. A parent page that publishes to several child frames uses one service per frame, each with its frame as the target.

```ts
import { IframeMessageService, Publish } from '@telperion/messenger/iframe';

class FrameEvents extends IframeMessageService {
  @Publish('theme')
  publishTheme(theme: Theme): void {}
}

const frames = [...document.querySelectorAll('iframe')].map((frame) => new FrameEvents('my-app', frame));

frames.forEach((events) => events.publishTheme('dark'));
```

## On the wire

An event is `{ topic, body, publisher }`, with no `id` and no `path`. Receivers tell requests apart by `path` and responses by `id`, so an older version of the library on the other end ignores events. The iframe transport prefixes the topic with the channel name, as it does a request's path, and WebRTC adds `type: 'event'`.

A custom transport that extends `MessageClient` or `MessageHost` implements the two abstract members of `MessageEndpoint`: the incoming events and how to send one. The [README](https://github.com/telperiontech/telperion/blob/main/libs/messenger/README.md#custom-transports) shows how.
