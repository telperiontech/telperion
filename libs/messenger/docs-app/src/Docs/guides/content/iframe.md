## Live demo

This page is the client. The lab frame below is a separate document on this docs remote's own origin, and hosts the requests. Each button sends one request over `window.postMessage`; the wire log lists what the page sent and saw, and what the frame received and answered.

<!-- demo -->

The frame's host has no target frame, so its listeners receive `{ data, sender }`: look at the `received` rows.

## Channels

Both ends name a channel. Messages of other channels are ignored, so several clients and hosts can share one window. Without a name, both use `MessengerIframeChannelDefault`.

```ts
const client = new AuthClient('auth');
const host = new AuthHost('auth');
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

Messages are posted with the target origin `*`, and a host without a frame accepts any sender. When a frame of another origin can talk to you, check `sender` or give the host its frame.

## Changing the frame

`initialize(frame)` points a client or host at another frame, for example after the old one was replaced.

```ts
host.initialize(document.querySelector<HTMLIFrameElement>('#sign-in')!);
```

## Both directions

`IframeMessageService` is a client and a host on the same channel and frame: decorate both `@Request` stubs and `@Listen` handlers in one class.
