## A data channel for messages

The WebRTC classes send requests over an `RTCDataChannel` of an `RTCPeerConnection` you set up. Both peers create the channel as a *negotiated* channel with the same name and id, so there is no offer/answer asymmetry for the channel itself: you only provide the connection.

```ts
import { Listen, Request, RTCMessageService } from '@telperion/messenger/rtc';
import { Observable } from 'rxjs';

class GamePeer extends RTCMessageService {
  @Request('move')
  sendMove(position: [number, number]): Observable<boolean> {
    return null!;
  }

  @Listen('move')
  move(position: [number, number]): boolean {
    return board.apply(position);
  }
}

const peer = new GamePeer(connection, 'game-events');

await peer.ready; // the channel is open
peer.sendMove([3, 4]).subscribe((accepted) => console.log(accepted));
```

```mermaid
sequenceDiagram
  participant A as Peer A
  participant B as Peer B
  Note over A,B: your RTCPeerConnection: offer, answer, ICE
  Note over A,B: both call createDataChannel("game-events", negotiated)<br/>the same name hashes to the same id, 0–1023
  Note over A,B: the channel opens on both sides: ready resolves
  A->>B: {"type":"request","path":"move","body":[3,4],"id":"..."}
  B-->>A: {"type":"response","id":"...","body":true,"completed":false}
  B-->>A: {"type":"response","id":"...","completed":true}
```

## Channel name and id

The id is derived from the channel name with an FNV-1a hash, in the range 0–1023, so both peers agree on it. Pass an explicit id as the third argument when you need a particular one. The name defaults to `MessengerRTCChannelDefault`.

## Connection and lifecycle

- The connection can be an `RTCPeerConnection`, a `Promise` of one, or a function returning either. Or omit it and call `initialize(connection, id?)` later.
- `initialize` also switches to another connection; it closes the previous channel first.
- `created` resolves with the channel once it exists, `ready` once it is open. Both follow the latest `initialize`.
- `readyState$` is an `Observable` of the channel's `readyState`: `connecting` until the channel exists, then `open` and `closed` as they happen. It replays the current state, follows the channel of each `initialize`, and does not complete. To stop at the first close: `readyState$.pipe(takeWhile(state => state !== 'closed', true))`.
- `terminate()` on a host or service closes the channel.

There is no need to wait for `open` before sending: a request sent on a closed channel fails on its own `Observable` (or `Promise`), as below. Use `readyState$` to show the connection or to hold work back until it is open.

When the channel closes, the client fails the requests that are still waiting, and a request sent after that fails right away:

```mermaid
sequenceDiagram
  participant A as Peer A (client)
  participant B as Peer B (host)
  A->>B: request "a"
  Note over A,B: the data channel closes
  Note over A: request "a" errors: data channel closed
  Note over B: responses on a closed channel are dropped
  A-xB: request "b" errors right away: the channel is closed
```

## Bodies are JSON

Messages travel as JSON text. Bodies and responses must survive `JSON.stringify`: no `Date` objects, `Map`s or class instances, and an `Error` arrives as an empty object (`{}`).

A frame that is not a message is ignored, and the channel keeps working: text that is not valid JSON, JSON that is not an object, binary data, and an object with an unknown `type`.
