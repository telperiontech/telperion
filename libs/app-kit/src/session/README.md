# @telperion/app-kit/session

The session of an app: whether there is one, whose it is, why it ended, and one renewal for everybody who needs it.

Every app with a sign-in writes the same code around it: a state that is not known at first, a token that is renewed once although ten requests fail together, two tabs that must not renew at the same time, a sign-out the other tabs hear of, and a lost connection that must not sign anybody out. `createSession` is that code. It knows no framework and no HTTP: a session can come from a server, from the main process of a desktop app or from a plain function. It is built on [RxJS](https://rxjs.dev).

```bash
npm install @telperion/app-kit rxjs
```

```ts
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { createSession, storedSession } from '@telperion/app-kit/session';

const session = createSession({
  source: storedSession<Grant>(new ReactiveWebLocalStorage('my-app'), 'session'),
  identity: grant => grant.user.id,
  expiresAt: grant => grant.expiresAt,
  renew: grant => api.refresh(grant.refreshToken), // new data, or null when the session is over
});

session.state$.subscribe(state => render(state));

await session.start(grant); // after a sign-in
await session.end();
```

Leave the type arguments of `createSession` out: the data's type comes from the source.

- Angular: [`@telperion/ng-pack/session`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/session) has a signal, route guards and an `HttpClient` interceptor.
- React: `useSession` of [`@telperion/react-utils`](https://www.npmjs.com/package/@telperion/react-utils).
- `fetch`: [`sessionFetch`](#with-fetch) of `@telperion/app-kit/session/http`.

## The state

`state$` emits the state now and after every change. `status` is one of three:

| `status` | Also has | |
| --- | --- | --- |
| `unknown` | | nothing has answered yet: show neither the app nor the sign-in page |
| `none` | `ended` | no session. `ended` is why the last one ended: `'here'`, `'elsewhere'` (another tab), `'refused'`, or `null` when there was none |
| `active` | `data`, `identity`, `facets` | |

Every state has `error`: the last read or renewal that failed, `null` once one succeeds. An error never ends a session, because what could not be asked is not known. The one exception is data that `identity` throws for, e.g. saved by an older version of the app: that is no session, with what was thrown as its `error`, so the app can ask for a new sign-in. `session.retry()` reads again.

Nothing is read before the first subscription, and one read serves everybody.

`identity$` emits whose session it is, only when that changes. Follow it to throw away what belongs to the person before:

```ts
session.identity$.pipe(skip(1)).subscribe(() => cache.clear());
```

## Where it comes from: `source`

| Where the long-lived token is | Source |
| --- | --- |
| in an `httpOnly` cookie: a website with its API on the same site | `cookieSession({ ask, mark })` |
| with the client: a browser extension, a desktop or phone app | `storedSession(storage, store)` |
| nowhere in this app: it is told who is signed in | a value, a Promise or an Observable of the data or `null` |
| somewhere else | your own: a stream and a write |

**`cookieSession`** keeps the data in the memory of the page, so no script can read a token from a store. It asks the server once per page load, and again to renew. A mark in `localStorage` tells the other tabs of a sign-in or a sign-out; it holds the `identity` and no token.

```ts
const session = createSession({
  source: cookieSession({ ask: () => api.refresh(), mark: 'my-app' }),
  identity: grant => grant.user.id,
});
```

**`storedSession`** keeps everything in a store of [`@telperion/reactive-storage`](https://www.npmjs.com/package/@telperion/reactive-storage) (`localStorage`, IndexedDB, `chrome.storage`). Scripts of the page can read it.

**Your own** emits what is saved at the moment of subscribing, then every change, and saves:

```ts
const source: SessionSource<Grant> = {
  data$: defer(() => merge(from(ipc.invoke('session:read')), ipcEvents('session:changed'))),
  write: data => ipc.invoke('session:write', data),
};
```

`start()` and `end()` exist when the source can be written.

## Signing in with a code: `PendingSignIns`

Some apps get their session with a single-use code: the server ends the sign-in at a page of the app, `/auth/callback?code=…`, and the page exchanges the code. A code alone signs in whoever opens that address. Somebody could finish a sign-in of their own and send you the unopened link, and you would work in their account.

`PendingSignIns` ties the code to the browser that began, as PKCE does. It keeps a random verifier in this browser and gives its hash, the challenge, to the server. The server takes a code only with its verifier.

```ts
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { PendingSignIns } from '@telperion/app-kit/session';

const pending = new PendingSignIns(new ReactiveWebLocalStorage('my-app'));

// The sign-in button
pending.begin().subscribe(challenge => location.assign(`${api}/auth/login?${new URLSearchParams({ challenge })}`));

// The page the sign-in ends at, with `code` and `challenge` in its address
pending.take(challenge).pipe(
  switchMap(verifier => auth.exchange({ code, verifier })),
  switchMap(grant => session.start(grant)),
).subscribe();
```

- Make the sign-in a button, not a link: the verifier must be stored before the browser leaves.
- Use a storage that all tabs share. A person who creates an account may come back in the tab that their mail program opened. Several sign-ins at once do not disturb each other.
- `take` gives a verifier once. It fails with `PendingSignIns.Unknown` when this browser began no such sign-in, finished it already, or it took longer than `lifetime` (15 minutes). Any text from the address is safe to pass.
- Never put the verifier in an address or a log.

On the server, `SignInCodes` of [`@telperion/nest-pack/sign-in`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#sign-in) makes and redeems such codes.

## Doing something with it: `run`

`run(work, options)` waits until the session is known, renews it first when it is about to expire (`expiresAt`), and calls `work` with its data. When the work fails because the session was refused, it is renewed and the work is called once more.

```ts
session.run(({ token }) => printer.print(file, token), {
  refused: error => (error instanceof TokenExpired ? 'session' : undefined),
}).subscribe();
```

- It returns a cold Observable: subscribe, or use `firstValueFrom`.
- Work of one identity is never repeated with the data of another.
- When the repeated work is refused too, it fails and the session stays: it was renewed a moment ago.
- Without a session it fails with `SessionMissing`, or does `otherwise()`.

`session.refuse('session')` says the same from outside, e.g. after a message of a WebSocket.

## Renewal

`renew` gets the data and answers with new data. The difference between its two failures matters most:

- **`null`: the session is over.** Only when the server said so.
- **An error: not known.** No connection, a 503, a timeout. The session stays, and the next use tries again.

One renewal runs at a time, across all tabs where the browser has Web Locks: the others take what it saved. It has 30 seconds. A result is saved only if the session it began from is still there, so a sign-out during a renewal stays a sign-out. There is no timer: a page nobody uses renews nothing.

Without `renew` a refused session is over.

A renewal is no sign-in: take a sign-in time from the server's answer, never from the clock at the renewal.

On the server, [`RefreshRotation`](https://github.com/telperiontech/telperion/tree/main/libs/nest-pack#refresh-tokens) of `@telperion/nest-pack` is a rule for refresh tokens that forgives a lost answer and still notices a stolen token.

## Facets

A facet is a fact about the session that comes and goes by itself: a recent sign-in, a subscription, acting for a customer. It is an object, or `null` while it is absent, given as a value, a Promise or an Observable.

```ts
const session = createSession({
  source,
  identity: grant => grant.user.id,
  facets: {
    recentSignIn: grant => validUntil(grant.recentUntil, { until: grant.recentUntil }),
    plan: grant => plan$(grant.user.id), // { name: 'Pro' } | null
  },
});

state.facets.recentSignIn?.until;
```

- `undefined` means not known yet.
- The latest value wins. `session.refuse('recentSignIn')`, or a refusal read by `run`, sets it to `null`; the session goes on and nothing is renewed.
- A renewal keeps the facets until they answer for the new data. Another identity clears them.
- A facet whose stream fails is `null`, and its error is reported as uncaught.

`validUntil(date, value)` is `value` until the date and `null` from then on. What does not come and go, like a name or a role, belongs to the data.

## With `fetch`

```ts
import { sessionFetch } from '@telperion/app-kit/session/http';

const api = sessionFetch(session, {
  token: grant => grant.accessToken,
  readRefusal: ({ status, code }) =>
    code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined,
});

const response = await api('/api/members');
```

`readRefusal` gets the `status`, the JSON `body` and its `code`; by default a 401 is about the session. The token goes out with every request, so use this for your own API only.

## Several sessions

There are no globals. Create one per account, each with a store of its own:

```ts
const openAccount = (id: string) => createSession({ source: storedSession<Grant>(storage, `session-${id}`), identity });
```

`session.dispose()` lets go of the source when an account is closed.
