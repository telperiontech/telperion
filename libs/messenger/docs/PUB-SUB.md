# Pub/sub: events with no reply

Design of `@Publish` / `@Subscribe`, the one-way events of `@telperion/messenger`, next to the request/response
pair `@Request` / `@Listen`.

## Why

A request has an `id`, an open subscription on the requesting side and a running handler on the answering side,
until it completes. That fits "give me this", not "this happened":

- A long-lived streaming `@Listen` subscription lives in the memory of the side that answers it. When that side
  goes away (a browser stops an idle worker, a frame reloads), the subscription is lost without a word.
- A `@Request` per event never completes when nobody answers it, so pending subscriptions pile up.

An event is published once, to whoever is on the channel at that moment, and leaves no state on either side.

| | `@Request` / `@Listen` | `@Publish` / `@Subscribe` |
|---|---|---|
| Started by | the side that asks | the side something happened on |
| On the wire | `path`, `body`, `id` | `topic`, `body`, `publisher` |
| Goes to | the answer goes back to the requester | everyone on the channel (see [Where an event goes](#where-an-event-goes)) |
| Pending state | a subscription and a handler, until completed | none: subscribing only filters what arrives |
| Completion and errors | `completed` and `error` flow back | none: no acknowledgement, no delivery guarantee |

## API

Two decorators on stub methods, like `@Request`. The topic and the type live in the stub's signature.

```typescript
class Stats extends BroadcastMessageService {
  @Publish('stats')
  publishStats(delta: StatsDelta): void {}

  @Subscribe('stats')
  stats(): Observable<StatsDelta> {
    return null!;
  }
}
```

- Calling a `@Publish` stub sends the event with its argument as the body and returns nothing.
- A `@Subscribe` stub returns an `Observable` of the bodies of the events of its topic. Subscribing writes nothing
  to the channel.
- There is no imperative `publish(topic, body)` / `events$(topic)`.

**Both sides publish and subscribe.** Unlike requests, events have no direction: `MessageClient`, `MessageHost` and
the `MessageService` of every transport can use both decorators.

## Semantics

- **No delivery guarantee, no acknowledgement.** An event that finds no subscriber is gone.
- **No replay.** A `@Subscribe` stream is hot: it emits the events that arrive after the subscription. A subscriber
  that needs the latest value keeps it itself (`shareReplay`) or the publisher publishes it again.
- **No echo.** An object never receives its own events, on any transport. Every object has a random publisher id,
  sent with each event, and its subscriptions drop events that carry it. Other objects in the same context (another
  service on the same `BroadcastChannel`, say) do receive them. The id is created when an event first needs it (the
  first published, or the first received on a subscribed topic), with `crypto.getRandomValues`. In a runtime without
  that function publishing throws and the subscription errors at that moment; there is no weaker fallback, and
  requests are not affected.
- **No end.** A `@Subscribe` stream neither completes nor errors; it ends when it is unsubscribed. An error thrown in
  one subscriber's `next` stays with that subscriber (RxJS reports it as unhandled) and the others keep receiving.
- **Sending waits, then drops.** Like a request, an event waits until the transport is ready (the worker or frame
  promise resolved, the data channel open). If the transport is closed then, or sending throws, the event is dropped
  without an error.

## Where an event goes

| Transport | A published event goes to | A subscriber receives events from |
|---|---|---|
| broadcast | every other object on the `BroadcastChannel` | every other object on the channel |
| worker | the worker given, or the main thread from inside a worker | the same worker, or the main thread |
| iframe | the target frame given, or `window.parent` without one | the target frame only, or any window without one |
| chrome client | the extension's host over the port | the host over the port |
| chrome host | every connected port of its name | any connected port; it does not relay events between ports |
| rtc | the peer on the data channel | the peer on the data channel |

The iframe rule is the client's rule for both sides: a host without a target frame publishes to `window.parent`. A
parent page that wants to publish to several child frames uses a service with a target frame for each. In the top
window `window.parent` is the window itself, so the event reaches only the other objects in that window.

## Wire format

```typescript
interface EventMessage<T = unknown> {
  topic: string;
  body: T;
  publisher: string;
}
```

An event has no `id` and no `path`. Today's receivers tell requests apart by `path` and responses by `id`, so they
ignore events: an older version of the library on the other end does not trip over them.

Transports wrap the event as they wrap requests:

- **iframe** prefixes the topic with the channel name, as it prefixes a request's `path`.
- **rtc** adds `type: 'event'`, next to `request` and `response`.

## How it fits the classes

- `MessageClient` and `MessageHost` both extend a new abstract `MessageEndpoint`, which owns the publisher id and
  declares two abstract members, under symbols like the rest of the protocol:
  - `[EVENTS$]`: the incoming events, already unwrapped by the transport (plain topic);
  - `[PUBLISH](event)`: sends an event the transport's way.
- Every transport implements both on its client and its host. A `MessageService` is a mixin of the two and uses the
  client's implementation.
- Adding abstract members breaks custom transports that extend `MessageClient` or `MessageHost` themselves, so the
  change ships as a major version (`feat!`). The request/response API itself does not change.
