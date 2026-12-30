# @telperion/ng-pack/session

A session of [`@telperion/app-kit/session`](https://www.npmjs.com/package/@telperion/app-kit) in Angular: its state as a signal, route guards that wait until it is known, and an interceptor that renews it.

## Quick start

```typescript
import { createSession, cookieSession } from '@telperion/app-kit/session';
import { noSessionGuard, sessionGuard, sessionInterceptor } from '@telperion/ng-pack/session';

export const session = createSession({
  source: cookieSession<Grant>({ ask: () => refresh(), mark: 'my-app' }),
  identity: grant => grant.user.id,
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter([
      { path: 'sign-in', component: SignInPage, canActivate: [noSessionGuard(session, { otherwise: '/' })] },
      { path: '', component: HomePage, canActivate: [sessionGuard(session, { otherwise: '/sign-in' })] },
    ]),
    provideHttpClient(withInterceptors([
      sessionInterceptor(request => (request.url.startsWith('/api/') ? session : null), { token: grant => grant.accessToken }),
    ])),
  ],
};
```

The guards and `sessionSignal` take the session or a function that gets it in an injection context, e.g. `() => inject(SESSION)`.

An app that is rendered on a server creates its session where nothing asks for it during the render, or gives it a source that answers there.

## `sessionSignal(session)`

The state as a signal, `unknown` until it is known:

```typescript
readonly account = sessionSignal(session);
```

```html
@switch (account().status) {
  @case ('unknown') { <app-splash [error]="account().error" (retry)="session.retry()" /> }
  @case ('none') { <a routerLink="/sign-in">Sign in</a> }
}
```

## Guards

| Guard | Opens the page |
| --- | --- |
| `sessionGuard(session, { otherwise })` | with a session |
| `facetGuard(session, name, { otherwise })` | with that facet, e.g. a recent sign-in |
| `noSessionGuard(session, { otherwise })` | without a session: the sign-in page |

- They wait while the answer is not known, also while the server cannot be reached. Show the state's `error` in the app's shell.
- `otherwise` is an address of the app, which gets the wanted page as its `next` parameter, or a function of the wanted page that answers as a guard does:

  ```typescript
  sessionGuard(session, { otherwise: next => (location.assign(signInUrl(next)), false) });
  ```
- `noSessionGuard` sends people with a session to `next`, but only to an address of this app. `nextUrl(next, fallback)` is that check, for use after a sign-in.
- A page that is open stays open when the session ends. To leave it:

  ```typescript
  session.identity$.pipe(skip(1), filter(identity => identity === null), takeUntilDestroyed()).subscribe(() => router.navigateByUrl('/sign-in'));
  ```

## `sessionInterceptor(sessionOf, options)`

`sessionOf` picks the session of each request, or none. Pick by address: the token goes with every request it answers for. Leave out the request that renews the session.

| Option | |
| --- | --- |
| `token` | the access token in the data, sent as `Authorization: Bearer …`; leave it out when a cookie carries it |
| `readRefusal` | what a failed answer (`status`, `code`, `body`) says: `'session'`, a facet's name or `undefined`. Default: 401 is `'session'` |

A refused request is sent once more after one renewal for all of them. A request without a session goes out as it is.

[`@telperion/ng-pack/http`](../http/README.md) has an interceptor with a token of its own (`ApiAuth`). Use one of the two for a request, not both; `provideApi` without `auth` still resolves the `@@service/path` addresses.
