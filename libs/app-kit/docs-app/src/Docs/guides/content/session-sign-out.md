## Signing out

`end()` ends the session on this device and resolves once it is gone. Telling the server is up to the app, while the session still works:

```ts
async function signOut() {
  await api('/auth/sign-out', { method: 'POST' }).catch(() => null); // also without a connection
  await session.end();
}
```

`end()` exists when the source can be written, as `start()` does. It rejects when the end cannot be saved, and the session then stays.

## Every tab hears of it

A session that ends in one tab ends in all of them, with `storedSession` and with `cookieSession`. When somebody else signs in, the other tabs follow as well. A page that was asleep, or came back from the back/forward cache, looks again when it wakes up.

With a source of your own, that is what `data$` tells: emit `null` when the session ended somewhere else.

## Why it ended

The state `none` has `ended`, the reason the last session of this page ended:

| `ended` | What happened | What to say |
| --- | --- | --- |
| `'here'` | this app called `end()` | nothing, the person knows |
| `'elsewhere'` | another tab or window ended it | “You signed out in another tab” |
| `'refused'` | the server did not renew it | “Please sign in again” |
| `null` | there was no session | nothing |

```ts
const MESSAGES = {
  here: null,
  elsewhere: 'You signed out in another tab.',
  refused: 'Your session has ended. Please sign in again.',
};

session.state$.subscribe(state => {
  if (state.status === 'none') showSignIn(state.ended && MESSAGES[state.ended]);
});
```

The reason is not stored: after a reload it is `null`.

## What does not end it

A lost connection, a 503 or a timeout ends nothing. The state keeps its `status` and tells the failure in `error`, so an app can show “no connection” next to what it already has. The next use tries again, and `session.retry()` reads the source again.

## Leaving nothing behind

`identity$` emits `null` once the session is over, and the new identity when somebody else signs in. Clear what belongs to a person there, instead of in the sign-out button: that way it also happens when the session ended in another tab or was refused.

```ts
import { skip } from 'rxjs';

session.identity$.pipe(skip(1)).subscribe(() => cache.clear());
```

`skip(1)` leaves out the first answer, which is about the session the page began with.
