## A code belongs to one browser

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
