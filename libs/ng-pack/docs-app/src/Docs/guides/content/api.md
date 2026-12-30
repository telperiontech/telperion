## Short URLs per service

`provideApi()` names the APIs an app talks to, and `apiInterceptor` sends `HttpClient` requests to them. A URL starting with `@@` carries the access token; one starting with `@` does not (sign-in, token refresh). Any other URL passes through unchanged.

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { apiInterceptor, provideApi } from '@telperion/ng-pack/http';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideApi({
      services: {
        '': () => inject(AppConfig).value$.pipe(map((config) => config.apiBaseUrl)), // the default service
        billing: 'https://billing.example.com',
      },
      auth: SessionService,
    }),
  ],
};
```

| URL | Sent to | Token |
| --- | --- | --- |
| `@@/projects` | `<default>/projects` | yes |
| `@@billing/invoices` | `<billing>/invoices` | yes |
| `@/auth/login` | `<default>/auth/login` | no |

A base URL may be a string, a signal, a `Promise` or an `Observable`, or a function returning one. Requests wait until it has a value, e.g. while the [runtime config](./app-config) loads.

## The session

`auth` is a service implementing `ApiAuth`. `token()` is read for every request and may be asynchronous, e.g. a token handed over by a microfrontend host.

```ts
@Injectable({ providedIn: 'root' })
export class SessionService implements ApiAuth {
  readonly #http = inject(HttpClient);
  readonly token = localStorageSignal<string>('session', 'token');

  refresh() {
    return this.#http.post<{ token: string }>('@/auth/refresh', null, { withCredentials: true }).pipe(
      map(({ token }) => token),
      tap((token) => this.token.set(token)),
    );
  }

  end() {
    this.token.delete();
  }
}
```

When an `@@` request fails with an expired token (status 401, or what `expired(error)` says), every request failing meanwhile waits for **one** `refresh()` and is sent again with the new token. Without `refresh`, or when it fails, `end()` is called. Send the refresh itself as an `@` request, so its failure does not start another one.

<!-- demo: http -->

The frame starts without a token, so the three `@@` requests fail with 401 and share one refresh before they are sent again. Expire the token on the server and load again: the server log shows the same single refresh.

## The session of another app

An app shown inside another one, such as a [micro frontend](./micro-frontends), can leave the token there: it gets a `fetch` from the app around it and gives it to `provideApi` in place of `auth`.

```ts
provideApi({ services: context.api, fetch: context.fetch });
```

`@@` requests then go out through the other app, and `HttpClient` behaves as usual, except that `fetch` reports no progress of an upload. The other app makes that function with `ApiSession.fetch`, which adds its token and renews it. Check the address before you send the token there:

```ts
const session = inject(ApiSession);
const context = {
  fetch: (input: string | URL | Request, init?: RequestInit) => session.fetch(allowed(input), init),
};
```

## Event streams on the same services

`SseClient` from `@telperion/ng-pack/sse-client` opens Server-Sent Events over `fetch`, as `Observable`s. With `withApiServices()` it takes the same `@@` and `@` URLs, sends the token on every connection attempt, and shares the token refresh with `HttpClient`.

```ts
providers: [
  provideHttpClient(withInterceptors([apiInterceptor])),
  provideApi({ services: { '': apiBaseUrl }, auth: SessionService }),
  provideSseClient(withApiServices()),
];

readonly notifications$ = inject(SseClient).start('@@/notifications');
```

Streams reconnect with `Last-Event-ID` after the server ends them, with a growing delay after failures; `withSseReconnect()` changes that. `withSseInterceptors()` adds interceptors that run on every connection attempt, inside the injection context.

<!-- demo: sse -->

The server ends each connection after four events. The client waits the `retry` time the server sent, reconnects with `Last-Event-ID`, and the numbers go on where they stopped. Uncheck the box to close the stream.
