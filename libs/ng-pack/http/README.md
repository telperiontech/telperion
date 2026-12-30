# @telperion/ng-pack/http

An `HttpClient` interceptor for apps that talk to one or more APIs with an access token: short
`@@service/path` URLs, the bearer token, and one shared token refresh when it expires.

## Features

- 🧭 **Short URLs per service** — `@@/projects` for the default API, `@@billing/invoices` for another service
- 🔐 **Token only where it belongs** — `@@` sends `Authorization: Bearer <token>`, `@` does not (sign-in, refresh)
- 🔄 **Refresh once** — when a token expires, every request failing meanwhile waits for one refresh and is sent again with the new token
- 🚪 **Session end** — no refresh, a refused refresh or a rejected new token calls your `end()`; a lost connection does not
- ⏳ **Late base URLs** — a base URL may be an `Observable` or `Promise` (e.g. a runtime config still loading); requests wait for it
- 🪟 **Token from another context** — `token()` may return a `Promise` or `Observable` (e.g. from a microfrontend host); requests wait for it
- 🏠 **Session of another app** — a `fetch` instead of `auth`: a micro frontend sends `@@` requests through its shell, and the token stays there

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/http`.

```bash
npm install @telperion/ng-pack
```

## Setup

```ts
import { inject } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { apiInterceptor, provideApi } from '@telperion/ng-pack/http';
import { map } from 'rxjs';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideApi({
      services: {
        '': () => inject(AppConfig).value$.pipe(map(config => config.apiBaseUrl)), // default service
        billing: 'https://billing.example.com',
      },
      auth: SessionService,
    }),
  ],
};
```

A service's base URL is a string, a `Signal`, a `Promise`, an `Observable`, or a function returning one
of them (called once, when the service is first used, in the injection context).

### Services that send requests while they are created

`provideApi()` depends on none of your services: the `auth` service is injected on the first `@@` request,
and each service's function is called when that service is first used. So both may depend on services that
send requests while they are created, e.g. a config service that loads `@/config` in its constructor or with
`fetcherSignal()`:

- an `@` request goes out at once; it needs neither the session nor any other service
- an `@@` request sent while the `auth` service is still being created waits until it is

When the `auth` service cannot be created, every `@@` request fails with that error, not with a circular
dependency.

## URLs

| URL | Sent to | Access token |
| --- | --- | --- |
| `@@/projects` | `<default>/projects` | yes |
| `@@billing/invoices?page=2` | `<billing>/invoices?page=2` | yes |
| `@/auth/login` | `<default>/auth/login` | no |
| `@billing/plans` | `<billing>/plans` | no |
| anything else | unchanged | unchanged |

A service name that is not in `services` fails the request with `Unknown API service '<name>'`.

## The session: `ApiAuth`

```ts
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiAuth } from '@telperion/ng-pack/http';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';
import { map, tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SessionService implements ApiAuth {
  readonly #http = inject(HttpClient);
  readonly token = localStorageSignal<string>('session', 'token');

  // Optional: what counts as an expired token (default: status 401)
  expired(error: HttpErrorResponse) {
    return (error.error as { message?: string } | null)?.message === 'TokenExpired';
  }

  // Optional: without it, an expired token ends the session at once
  refresh() {
    return this.#http.post<{ token: string }>('@/auth/refresh', null, { withCredentials: true })
      .pipe(map(({ token }) => token), tap(token => this.token.set(token)));
  }

  end() {
    this.token.delete();
  }
}
```

What happens when a `@@` request fails:

```mermaid
flowchart TD
  F[request fails] --> X{expired?}
  X -- no --> E[fails with its error]
  X -- yes --> C{token changed meanwhile?}
  C -- yes --> R[send again with the current token]
  C -- no --> H{refresh?}
  H -- no --> END[end, fails with its error]
  H -- yes --> S[one shared refresh] --> OK{refreshed?}
  OK -- no --> END
  OK -- server not reached --> E
  OK -- yes --> R
  R --> X2{expired again?}
  X2 -- yes --> END
  X2 -- no --> D[response or error]
```

Send the refresh itself as an `@` (anonymous) request, so its own failure does not start another refresh.

### Token from another context

An app that gets its token from somewhere else (a microfrontend remote from its host, an iframe, a worker)
can return it asynchronously. Each request waits for the token, so the host can renew one that is about to
expire before handing it over:

```ts
@Injectable({ providedIn: 'root' })
export class RemoteSession implements ApiAuth {
  readonly #host = inject(HostBridge); // getAccessToken(): Promise<string | null>

  token = () => this.#host.getAccessToken();
  refresh = () => this.#host.refreshAccessToken();
}
```

Only the first value of an `Observable` is used, so it may keep running after that; one that completes
without a value sends the request without a token.

### Requests through another app

An app that is shown inside another one, such as a micro frontend, may get a `fetch` instead of a token: the app around it adds the token, renews it, and gives the response. Give that function in place of `auth`:

```ts
provideHttpClient(withInterceptors([apiInterceptor])),
provideApi({ services: context.api, fetch: context.fetch }),
```

`@@` requests go out with that `fetch`, `@` requests as always. `HttpClient` behaves as usual: errors, typed responses, `timeout`, cancelling, and the progress of a download. What is different:

- `fetch` reports no progress of an **upload**.
- Interceptors after `apiInterceptor` do not see `@@` requests, so put your own before it.
- `SseClient` does not use it: an `@@` event stream goes out without a token.

The app around it makes the function with `ApiSession.fetch`, which sends a request with the session of its own `provideApi({ auth })` and once more when the token had expired:

```ts
const session = inject(ApiSession);

const context = {
  fetch: (input: string | URL | Request, init?: RequestInit) => session.fetch(this.allowed(input), init),
};
```

**The token goes to whatever address it is called with**, so check the address first (`allowed` above is yours). A refused request gives its response, as `fetch` does; only a request that got no answer fails.

## API Reference

### `provideApi(options: ApiOptions): EnvironmentProviders`

| Option | Type | Description |
| --- | --- | --- |
| `services` | `Record<string, ApiBaseUrl \| (() => ApiBaseUrl)>` | Base URL by service name; `''` is the default service |
| `auth` | `ProviderToken<ApiAuth>` | The session; without it `@@` requests carry no token |
| `fetch` | `ApiFetch` | Sends the `@@` requests with the session of the app around this one; instead of `auth` |

### `apiInterceptor: HttpInterceptorFn`

Add it with `withInterceptors([apiInterceptor])`. It needs `provideApi()`.

### `apiHeadersInterceptor(options): HttpInterceptorFn`

Adds headers to the requests of one service, e.g. the tenant or organization the user works in. The headers
are read for each request in the interceptor's injection context, so a signal (or a function that injects
one) keeps them current. Other services, anonymous (`@`) requests and full URLs pass as they are. Put it
before `apiInterceptor`, which turns the `@@` URL into the full URL.

```ts
provideHttpClient(withInterceptors([
  apiHeadersInterceptor({ headers: () => inject(ActiveOrganization).headers() }),
  apiInterceptor,
]))
```

| Option | Type | Description |
| --- | --- | --- |
| `headers` | `() => Record<string, string>` | The headers, read per request in an injection context |
| `service` | `string` | The service whose requests get them; default `''` |
| `authenticated` | `boolean` | `@@` requests (default `true`) or `@` requests (`false`) |

### `ApiAuth`

| Member | Description |
| --- | --- |
| `token()` | The current access token: a value, or a `Promise`/`Observable` whose first value is used (none when it completes empty); read again for every request and retry. When it fails, the request fails with its error and the session does not end |
| `refresh?()` | A new access token (`ObservableInput<string>`); shared by the requests failing meanwhile |
| `expired?(error)` | Whether a failure means the token is no longer valid; default status 401 |
| `end?(error)` | The session is over; receives the refresh's or the request's error. Not called when the refresh could not reach the server (status 0, 408, 429, 5xx) |

### Other transports: `ApiServices`, `ApiSession`, `ApiUrl`

`provideApi()` also provides the pieces `apiInterceptor` is built from, so other transports resolve the same
URLs and share the same token refresh. `withApiServices()` of
[`@telperion/ng-pack/sse-client`](../sse-client/README.md#api-services) uses them for event streams.

| Export | Description |
| --- | --- |
| `ApiUrl.parse(url)` | The `authenticated` flag, `service` and `path` of an `@@`/`@` URL, or `null` |
| `ApiServices.url(target)` | The full URL of an `ApiUrl`, once its base URL has a value; fails for an unknown service |
| `ApiSession.authorized(send, failure)` | Calls `send(token)` with the current token and, when it fails as expired, once more with a renewed one; `failure` maps the transport's error to the `HttpErrorResponse` that `ApiAuth.expired` judges, or `null` |
| `ApiSession.fetch(input, init)` | `fetch` with this session, for an app inside this one; see [above](#requests-through-another-app) |

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
