# @telperion/ng-pack/http

An `HttpClient` interceptor for apps that talk to one or more APIs with an access token: short
`@@service/path` URLs, the bearer token, and one shared token refresh when it expires.

## Features

- 🧭 **Short URLs per service** — `@@/projects` for the default API, `@@billing/invoices` for another service
- 🔐 **Token only where it belongs** — `@@` sends `Authorization: Bearer <token>`, `@` does not (sign-in, refresh)
- 🔄 **Refresh once** — when a token expires, every request failing meanwhile waits for one refresh and is sent again with the new token
- 🚪 **Session end** — no refresh, a failed refresh or a rejected new token calls your `end()`
- ⏳ **Late base URLs** — a base URL may be an `Observable` or `Promise` (e.g. a runtime config still loading); requests wait for it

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
of them (called once, in the injection context).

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
  OK -- yes --> R
  R --> X2{expired again?}
  X2 -- yes --> END
  X2 -- no --> D[response or error]
```

Send the refresh itself as an `@` (anonymous) request, so its own failure does not start another refresh.

The gateway resolves the session on the first `@@` request, not when it is created. So the session
may send `@` requests while it is constructed, e.g. renew its token on start-up, without a circular
dependency between the session, `HttpClient` and the interceptor.

## API Reference

### `provideApi(options: ApiOptions): EnvironmentProviders`

| Option | Type | Description |
| --- | --- | --- |
| `services` | `Record<string, ApiBaseUrl \| (() => ApiBaseUrl)>` | Base URL by service name; `''` is the default service |
| `auth` | `ProviderToken<ApiAuth>` | The session; without it `@@` requests carry no token |

### `apiInterceptor: HttpInterceptorFn`

Add it with `withInterceptors([apiInterceptor])`. It needs `provideApi()`.

### `ApiAuth`

| Member | Description |
| --- | --- |
| `token()` | The current access token |
| `refresh?()` | A new access token (`ObservableInput<string>`); shared by the requests failing meanwhile |
| `expired?(error)` | Whether a failure means the token is no longer valid; default status 401 |
| `end?(error)` | The session is over; receives the refresh's or the request's error |

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
