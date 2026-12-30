## One place that knows

`createSession` needs two things: where the session comes from, and whose it is.

```ts
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { createSession, storedSession } from '@telperion/app-kit/session';

const session = createSession({
  source: storedSession<Grant>(new ReactiveWebLocalStorage('my-app'), 'session'),
  identity: grant => grant.user.id,
  expiresAt: grant => grant.expiresAt,
  renew: grant => auth.renew(grant.refreshToken), // new data, or null when the session is over
});

await session.start(grant); // after a sign-in
```

`Grant` is your own type: whatever your server gives after a sign-in. Leave the type arguments of `createSession` out, the data's type comes from the source.

Its methods can be passed around detached, e.g. `onClick={session.retry}`.

## The state

`state$` emits the state now and after every change. `status` is one of three:

| `status` | Also has | |
| --- | --- | --- |
| `unknown` | | nothing has answered yet: show neither the app nor the sign-in page |
| `none` | `ended` | no session, and [why the last one ended](/app-kit/guides/session-sign-out) |
| `active` | `data`, `identity`, `facets` | |

```ts
session.state$.subscribe(state => {
  switch (state.status) {
    case 'unknown': return showSplash(state.error);
    case 'none': return showSignIn(state.ended);
    case 'active': return showApp(state.data.user);
  }
});
```

Every state has `error`: the last read or renewal that failed, `null` once one succeeds. An error never ends a session, because what could not be asked is not known. The one exception is data that `identity` throws for, e.g. saved by an older version of the app: that is no session, with what was thrown as its `error`, so the app can ask for a new sign-in. `session.retry()` reads again.

Nothing is read before the first subscription, and one read serves everybody.

## Where it comes from: source

| Where the long-lived token is | Source |
| --- | --- |
| in an `httpOnly` cookie: a website with its API on the same site | `cookieSession({ ask, mark })` |
| with the client: a browser extension, a desktop or phone app | `storedSession(storage, store)` |
| nowhere in this app: it is told who is signed in | a value, a Promise or an Observable of the data or `null` |
| somewhere else | your own: a stream and a write |

`start()` and `end()` exist when the source can be written.

### cookieSession

The data stays in the memory of the page, so no script can read a token from a store. The server is asked once per page load, and again to renew. A mark in `localStorage` tells the other tabs of a sign-in or a sign-out; it holds the `identity` and no token.

```ts
import { cookieSession, createSession } from '@telperion/app-kit/session';

const session = createSession({
  source: cookieSession({ ask: () => auth.refresh(), mark: 'my-app' }),
  identity: grant => grant.user.id,
});
```

`ask` answers with the data, with `null` when there is no session, or fails when it could not find out.

### storedSession

Everything is kept in a store of [`@telperion/reactive-storage`](/reactive-storage): `localStorage`, IndexedDB or `chrome.storage`. Scripts of the page can read it, so a website whose API is on the same site is safer with `cookieSession`.

### Your own

A source emits what is saved at the moment of subscribing, then every change, and saves. For example a session in the main process of a desktop app:

```ts
import type { SessionSource } from '@telperion/app-kit/session';
import { defer, from, merge } from 'rxjs';

const source: SessionSource<Grant> = {
  data$: defer(() => merge(from(ipc.invoke('session:read')), ipcEvents('session:changed'))),
  write: data => ipc.invoke('session:write', data),
};
```

## Whose it is: identity

The same identity means the session was renewed. Another one means it is another session: its [facets](/app-kit/guides/session-facets) start anew, and no work of the old one is repeated with it.

`identity$` emits only when it changes. Follow it to throw away what belongs to the person before:

```ts
import { skip } from 'rxjs';

session.identity$.pipe(skip(1)).subscribe(() => cache.clear());
```

## Several sessions

There are no globals. Create one per account, each with a store of its own:

```ts
const openAccount = (id: string) => createSession({
  source: storedSession<Grant>(storage, `session-${id}`),
  identity: grant => grant.user.id,
});
```

`session.dispose()` lets go of the source when an account is closed.
