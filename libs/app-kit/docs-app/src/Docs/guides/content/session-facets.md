## Facts that come and go

Some facts belong to a session and change by themselves: a recent sign-in that runs out after ten minutes, a subscription, acting for a customer. A facet is such a fact: an object, or `null` while it is absent.

```ts
import { createSession, validUntil } from '@telperion/app-kit/session';

const session = createSession({
  source,
  identity: grant => grant.user.id,
  facets: {
    recentSignIn: grant => validUntil(grant.recentUntil, { until: grant.recentUntil }),
    plan: grant => plan$(grant.user.id), // an Observable of { name: 'Pro' } or null
  },
});
```

Each facet is a function of the session's data, and answers with a value, a Promise or an Observable. What does not come and go, like a name or a role, belongs to the data.

## Reading them

An active state has them by name:

```ts
session.state$.subscribe(state => {
  if (state.status === 'active') showPlan(state.facets.plan?.name ?? 'Free');
});
```

| Value | |
| --- | --- |
| an object | it holds |
| `null` | it is absent |
| `undefined` | not known yet |

Wait for `undefined` to pass before you send somebody away, e.g. to a page that asks for the password again.

## A fact that runs out: validUntil

`validUntil(date, value)` is `value` until the date and `null` from then on. The date is a `Date` or milliseconds since the epoch. A missing date, or one that has passed, gives `null` at once. The clock is looked at again when the page wakes up, as timers stand still while a device sleeps.

## When the server disagrees

The server decides, and the app may be wrong about a facet. `session.refuse('recentSignIn')` sets it to `null`. The session goes on and nothing is renewed. Work that `run` calls can say the same through `refused`, by naming the facet:

```ts
session.run(({ accessToken }) => deleteAccount(accessToken), {
  refused: error => (error instanceof RecentSignInRequired ? 'recentSignIn' : undefined),
}).subscribe();
```

The work is not called again, because a renewal would not help: it fails with its error, and the state shows that the facet is missing.

## When the session changes

- A renewal keeps the facets until they answer for the new data, so nothing flickers.
- Another identity clears them.
- A facet whose stream fails is `null`, and its error is reported as uncaught.
