## One session for the app

[`@telperion/app-kit/session`](https://www.npmjs.com/package/@telperion/app-kit) holds a sign-in: whether there is one, whose it is, and one renewal for everybody who needs it. `@telperion/ng-pack/session` connects it to Angular, with the state as a signal, route guards that wait for it, and an interceptor that sends the token.

```bash
pnpm add @telperion/app-kit
```

```ts
// session.ts
import { cookieSession, createSession } from '@telperion/app-kit/session';

export const session = createSession({
  // refresh() asks the server: the grant, null when there is no session, an error when it cannot be told
  source: cookieSession<Grant>({ ask: () => refresh(), mark: 'my-app' }),
  identity: (grant) => grant.user.id,
});
```

```ts
// app.config.ts
import { noSessionGuard, sessionGuard, sessionInterceptor } from '@telperion/ng-pack/session';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter([
      { path: 'sign-in', component: SignInPage, canActivate: [noSessionGuard(session, { otherwise: '/' })] },
      { path: '', component: HomePage, canActivate: [sessionGuard(session, { otherwise: '/sign-in' })] },
    ]),
    provideHttpClient(
      withInterceptors([
        sessionInterceptor((request) => (request.url.startsWith('/api/') ? session : null), {
          token: (grant) => grant.accessToken,
        }),
      ]),
    ),
  ],
};
```

`cookieSession` suits a website whose long-lived token is in an `httpOnly` cookie. An extension or a desktop app keeps its session in a store with `storedSession`.

The guards and `sessionSignal()` also take a function that gets the session, for one that lives in an injection token: `() => inject(SESSION)`.

## The state as a signal

`sessionSignal()` is `unknown` until the first answer, then `none` or `active`:

```ts
@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterOutlet],
  template: `
    @let state = account();
    @switch (state.status) {
      @case ('unknown') {
        @if (state.error) {
          <p role="alert">Could not reach the server.</p>
          <button (click)="session.retry()">Try again</button>
        }
      }
      @case ('none') {
        <a routerLink="/sign-in">Sign in</a>
      }
      @case ('active') {
        <p>{{ state.data.user.name }}</p>
      }
    }
    <router-outlet />
  `,
})
export class Shell {
  protected readonly session = session;
  protected readonly account = sessionSignal(session);
}
```

A server that cannot be reached signs nobody out. The state keeps its `status` and says what failed in `error`.

## Guards

| Guard | Opens the page |
| --- | --- |
| `sessionGuard` | with a session |
| `noSessionGuard` | without one: the sign-in page |
| `facetGuard` | with a facet of the session, such as a recent sign-in |

The guards wait while the state is `unknown`, so a reload does not flash the sign-in page. While the server cannot be reached they keep waiting: show the `error` in the shell, as above.

`otherwise` is where to go instead. An address gets the wanted page as its `next` parameter. `sessionGuard` and `facetGuard` also take a function, e.g. to leave for a sign-in page on another site:

```ts
sessionGuard(session, { otherwise: (next) => (location.assign(signInUrl(next)), false) });
```

A guard only decides whether a page opens. An open page stays when the session ends, so leave it from the shell:

```ts
constructor() {
  const router = inject(Router);

  session.identity$
    .pipe(skip(1), filter((identity) => identity === null), takeUntilDestroyed())
    .subscribe(() => router.navigateByUrl('/sign-in'));
}
```

## The sign-in page

The page starts the session with what the server answered, then goes to `next`:

```ts
@Component({
  selector: 'app-sign-in',
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form (tngValidSubmit)="signIn.run($event)">
      <input type="email" name="email" ngModel required email aria-label="Email" />
      <input type="password" name="password" ngModel required aria-label="Password" />
      @if (signIn.message(); as message) {
        <p role="alert">{{ message }}</p>
      }
      <button type="submit" [disabled]="signIn.pending()">Sign in</button>
    </form>
  `,
})
export class SignInPage {
  readonly #router = inject(Router);
  readonly #next = queryParam('next');

  protected readonly signIn = actionSignal({
    request: (credentials: Credentials, { http }) =>
      http.post<Grant>('/auth/sign-in', credentials).pipe(
        switchMap((grant) => session.start(grant)),
        switchMap(() => this.#router.navigateByUrl(nextUrl(this.#next(), '/'))),
      ),
  });
}
```

Always pass `next` through `nextUrl()`. It comes from the URL, so anybody can put another site there; `nextUrl()` lets only addresses of this app through and gives the fallback for the rest. `noSessionGuard` does the same for people who already have a session.

## Requests

`sessionInterceptor()` picks the session of each request by its address, so the token goes to your own API only. Leave out the request that renews the session.

When the server refuses a request with 401, the session is renewed once for all requests that failed, and each of them is sent once more. Without a session, a request goes out as it is. Leave `token` out when a cookie carries it.

This replaces the `auth` of [`provideApi()`](./api): use one of the two for a request, not both. `provideApi()` without `auth` still resolves the `@@service/path` addresses.

## A recent sign-in, a plan: facets

A facet is a fact about the session that comes and goes by itself. The session declares it, a guard asks for it, and `readRefusal` tells the session when the server misses it:

```ts
export const session = createSession({
  source: cookieSession<Grant>({ ask: () => refresh(), mark: 'my-app' }),
  identity: (grant) => grant.user.id,
  facets: {
    recentSignIn: (grant) => validUntil(grant.recentUntil, { until: grant.recentUntil }),
  },
});
```

```ts
{
  path: 'danger-zone',
  component: DangerZonePage,
  canActivate: [
    sessionGuard(session, { otherwise: '/sign-in' }),
    facetGuard(session, 'recentSignIn', { otherwise: '/confirm' }),
  ],
}
```

```ts
sessionInterceptor((request) => (request.url.startsWith('/api/') ? session : null), {
  token: (grant) => grant.accessToken,
  readRefusal: ({ status, code }) =>
    code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined,
});
```

Put `sessionGuard` first: without a session there are no facets either, and those people belong on the sign-in page.
