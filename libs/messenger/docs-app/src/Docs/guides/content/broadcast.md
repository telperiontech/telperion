## One channel, every context of the origin

A `BroadcastChannel` reaches every tab, window, frame and worker of the same origin that opened a channel of the same name. Messenger's broadcast classes use it as their transport: a request reaches every host on the channel, in every other context.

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

The channel name defaults to `MESSENGER_DEFAULT_CHANNEL`. Give your app its own, so libraries using messenger do not hear each other.

## Several answers

A `BroadcastChannel` does not deliver a message to the channel object that posted it, but every other host on the channel answers. When three tabs are open, a request from one of them gets the responses of the other two, on the same `Observable`: plan for more than one answer, or none.

`{ single: true }` takes the first answer and ignores the rest.

## Without a demo here

This site's live demos run inside a frame on the docs remote's own origin, so that nothing they do reaches the shell or other pages. A broadcast demo needs two contexts of that origin; it is planned for a later version of these docs.
