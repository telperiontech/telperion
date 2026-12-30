## Work that needs the session: run

`run(work, options)` waits until the session is known and calls `work` with its data. When the work fails because the session was refused, the session is renewed and the work is called once more. `refused` tells which errors mean that:

```ts
session.run(({ accessToken }) => printer.print(file, accessToken), {
  refused: error => (error instanceof TokenExpired ? 'session' : undefined),
}).subscribe();
```

- It returns a cold Observable: subscribe, or use `firstValueFrom`.
- Work of one identity is never repeated with the data of another.
- When the repeated work is refused too, it fails and the session stays: it was renewed a moment ago.
- Without a session it fails with `SessionMissing`, or does `otherwise()`.

For HTTP requests there is [`sessionFetch`](/app-kit/guides/session-fetch), which is built on it.

## One at a time

However many pieces of work are refused together, one renewal runs and all of them wait for it:

```mermaid
sequenceDiagram
  participant A as Request 1
  participant B as Request 2
  participant S as Session
  participant R as Server
  A->>R: old token
  B->>R: old token
  R-->>A: 401
  R-->>B: 401
  A->>S: refused
  B->>S: refused
  S->>R: renew (once)
  R-->>S: new data
  S-->>A: new token
  S-->>B: new token
  A->>R: again
  B->>R: again
```

It also holds across tabs, where the browser has Web Locks: the others wait for their turn, find what the first one saved and take it. This matters for refresh tokens that work once. On the server, [`RefreshRotation`](/nest-pack/refresh-tokens/refresh-rotation) of `@telperion/nest-pack` is a rule for such tokens that forgives a lost answer and still notices a stolen token.

## Try it

Sign in, expire the token, and send four requests. The server's log shows four refusals, one renewal and four answers. Then let the auth server refuse, or not answer, and do it again.

<!-- demo: renewal -->

## Refused, or not known

`renew` gets the data and answers with new data. The difference between its two failures matters most:

- `null`: **the session is over.** Only when the server said so.
- An error: **not known.** No connection, a 503, a timeout. The session stays, and the next use tries again.

```ts
async function renew(grant: Grant): Promise<Grant | null> {
  const response = await fetch('/auth/renew', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: grant.refreshToken }),
  });

  if (response.status === 401) return null; // the server knows the token, and says no
  if (!response.ok) throw new Error(`Renewal failed: ${response.status}`);

  return response.json();
}
```

Send it with plain `fetch`, not with a `sessionFetch` of the same session: that one would wait for the renewal it is part of.

Without `renew` a refused session is over. A `cookieSession` renews with its `ask`.

## Before it expires

With `expiresAt` the session is renewed up to 30 seconds before the data stops working, instead of after a refusal. When it cannot be renewed then, the data is used to its end.

There is no timer. A renewal happens when somebody uses the session, so a page nobody uses renews nothing.

## Good to know

- A renewal has 30 seconds. After that it counts as failed, and the others go on.
- A result is saved only if the session it began from is still there, so a sign-out during a renewal stays a sign-out.
- A renewal is saved also when nobody waits for it any more.
- `session.refuse('session')` says from outside that the session is not accepted, e.g. after a message of a WebSocket.
- A renewal is no sign-in: take a sign-in time from the server's answer, never from the clock at the renewal.
