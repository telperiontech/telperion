# @telperion/ng-pack/sse-client

Angular service for Server-Sent Events with RxJS Observables and HttpClient-inspired interceptors, built on [`@telperion/sse`](https://github.com/telperiontech/telperion/tree/main/libs/sse).

## Features

- 🔐 **Over `fetch`, not `EventSource`** - send headers (`Authorization`), any `fetch` option, and see why a connection failed
- 🔄 **Reconnection with resume** - reconnects with `Last-Event-ID`, with a growing delay after failures; configurable
- 🔗 **HttpClient-inspired interceptors** - functional and class-based, run on every connection attempt inside the injection context
- 🧭 **`provideApi()` URLs** - `@@service/path` streams with the access token and the token refresh shared with `HttpClient` ([API services](#api-services))
- 🚀 **Observable-based API** - `start()` for data, `events()` for events, `connect()` for connection messages, `state()` (or the `sseStateSignal()` signal) for the folded connection state; `for await` works too
- 🧹 **Automatic cleanup** - unsubscribing aborts the request

## Installation

This is a secondary entry point of `@telperion/ng-pack`. Import from `@telperion/ng-pack/sse-client`.

```bash
npm install @telperion/ng-pack
```

## Setup

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideSseClient } from '@telperion/ng-pack/sse-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSseClient(),
  ]
};
```

## Usage

```typescript
import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { SseClient } from '@telperion/ng-pack/sse-client';
import { map } from 'rxjs';

interface StockUpdate {
  symbol: string;
  price: number;
}

@Component({
  selector: 'app-stock-ticker',
  template: `
    @if (update$ | async; as update) {
      <span>{{ update.symbol }}: {{ update.price }}</span>
    }
  `,
  imports: [AsyncPipe]
})
export class StockTickerComponent {
  private sseClient = inject(SseClient);

  update$ = this.sseClient.start('/api/stocks/stream').pipe(map(data => JSON.parse(data) as StockUpdate));
}
```

`SseClient` is the [`SseClient` of `@telperion/sse`](https://github.com/telperiontech/telperion/tree/main/libs/sse#client) configured from DI, so it has all of its methods:

| Method | Emits |
| --- | --- |
| `start<T = string>(url, options?)` | the `data` of `message` events (events without an `event` field) |
| `events(url, options?)` | every event: `{ type, data, id }` |
| `connect(url, options?)` | `open`, `event` and `reconnecting` messages, e.g. to show the connection state |
| `state(url, options?)` | the connection state: status, last event ID and the latest `keep` events |

`options` are `fetch` options (headers, credentials, method, body, …) plus `lastEventId` (resume after this event) and `reconnect` (see below). The streams are cold: each subscription opens its own connection, and unsubscribing (or the `AsyncPipe`) closes it.

### Connection state as a signal

`sseStateSignal(url, options?)` is `state()` of the injected `SseClient` as a signal. Call it in an injection context: the stream opens at once and closes with that context (e.g. the component). It starts with `connecting` and ends with `closed` (`@telperion/sse` 1.3+). With `@telperion/sse` 2, a stream that fails past reconnection ends as `{ type: 'closed', error }` and reading the signal never throws; with 1.x, reading it throws that error.

```typescript
import { Component } from '@angular/core';
import { sseStateSignal } from '@telperion/ng-pack/sse-client';

@Component({
  selector: 'app-ticker',
  template: `
    <p>Connection: {{ ticks().status.type }}</p>
    <ol>
      @for (tick of ticks().events; track tick.id) {
        <li>{{ tick.data }}</li>
      }
    </ol>
  `,
})
export class TickerComponent {
  protected readonly ticks = sseStateSignal('/api/ticks', { keep: 6 });
}
```

## Interceptors

Interceptors run in order on **every connection attempt**, reconnections included, inside the injection context: they can `inject()`, change the request (`url`, `init`, `lastEventId`) and map the attempt's messages.

```typescript
import { inject } from '@angular/core';
import { SseInterceptorFn } from '@telperion/ng-pack/sse-client';
import { switchMap, take } from 'rxjs';

export const authInterceptor: SseInterceptorFn = (req, next) =>
  inject(Session).accessToken$.pipe(
    take(1),
    switchMap(token => next({ ...req, init: { ...req.init, headers: { ...req.init.headers, authorization: `Bearer ${token}` } } })),
  );
```

```typescript
provideSseClient(
  withSseInterceptors(loggingInterceptor, authInterceptor)
)
```

### Class-based interceptors

Provide a class with `sseIntercept()` through the `SSE_INTERCEPTORS` token. They run before the functional ones. One class can serve both `HttpClient` and `SseClient`:

```typescript
import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HTTP_INTERCEPTORS } from '@angular/common/http';
import { SseConnectionMessage, SseInterceptor, SseNextFn, SseRequest, SSE_INTERCEPTORS } from '@telperion/ng-pack/sse-client';
import { Observable } from 'rxjs';

@Injectable()
export class BaseApiInterceptor implements HttpInterceptor, SseInterceptor {
  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(req.clone({ url: BaseApiInterceptor.#url(req.url) }));
  }

  sseIntercept(request: SseRequest, next: SseNextFn): Observable<SseConnectionMessage> {
    return next({ ...request, url: BaseApiInterceptor.#url(request.url) });
  }

  static #url(url: string): string {
    return `https://api.example.com/${url}`;
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: HTTP_INTERCEPTORS, useClass: BaseApiInterceptor, multi: true },
    { provide: SSE_INTERCEPTORS, useClass: BaseApiInterceptor, multi: true },
    provideHttpClient(withInterceptorsFromDi()),
    provideSseClient(),
  ]
};
```

## API services

With [`provideApi()` of `@telperion/ng-pack/http`](../http/README.md), `withApiServices()` resolves the same
`@@service/path` and `@service/path` URLs for event streams as `apiInterceptor` does for `HttpClient`:

```typescript
providers: [
  provideHttpClient(withInterceptors([apiInterceptor])),
  provideApi({ services: { '': () => inject(AppConfig).apiBaseUrl$ }, auth: SessionService }),
  provideSseClient(withApiServices()),
]

notifications$ = inject(SseClient).start('@@/notifications');
```

- The URL goes to the service's base URL, once it has a value.
- `@@` streams send `Authorization: Bearer <token>`. The token is read on every connection attempt, so reconnections send the current one; an asynchronous `ApiAuth.token()` is waited for.
- When an `@@` connection is refused as expired (`ApiAuth.expired`, which gets the response as an `HttpErrorResponse` with its body, or status 401), the token is renewed once — with the same refresh as `HttpClient` requests failing meanwhile — and the connection is tried again. When that is not possible, `ApiAuth.end()` is called and the stream fails with the `SseResponseError` (read its body with [`sseHttpErrorResponse()`](#error-handling)).
- Other URLs pass through.

Without `provideApi()` in the same or a parent injector, creating `SseClient` throws.

## Base `fetch` options

`withBaseInit()` merges `fetch` options into every request. Per-call options win; headers are merged one by one.

```typescript
provideSseClient(
  withBaseInit({ credentials: 'include', headers: { 'x-client': 'web' } })
)
```

## Reconnection

By default a stream reconnects after the server ends it, and after failures other than refused responses (`SseResponseError`), with a delay that doubles per failure in a row up to 30 seconds. Every reconnection sends the last event ID seen as `Last-Event-ID`. `withSseReconnect()` sets the defaults of all streams; the `reconnect` option of a stream overrides them.

```typescript
import { SseResponseError } from '@telperion/sse';

provideSseClient(
  withSseReconnect({
    when: error => !(error instanceof SseResponseError) || error.status === 401,
    count: 10,
  })
)

// Never reconnect: the stream completes when the server ends it, and errors when it fails
provideSseClient(withSseReconnect(false))
```

See [Reconnection in `@telperion/sse`](https://github.com/telperiontech/telperion/tree/main/libs/sse#reconnection) for every option.

## Error handling

A stream errors when a failure may not heal (`when` returns `false`) or the failures in a row run out. A refused response is an `SseResponseError` (re-exported here from `@telperion/sse`) with its `status` and `Response`:

```typescript
import { SseResponseError } from '@telperion/ng-pack/sse-client';

data$ = this.sseClient.start('/api/feed').pipe(
  catchError((error: unknown) => (error instanceof SseResponseError && error.status === 403 ? of('no access') : throwError(() => error))),
);
```

To handle a refused stream like a failed `HttpClient` request, `sseHttpErrorResponse(error)` reads it as an `HttpErrorResponse` whose `error` is the body (JSON, else text, else `null`). It emits `null` for other failures, and reads a clone, so the `Response` stays readable:

```typescript
import { sseHttpErrorResponse } from '@telperion/ng-pack/sse-client';

events$ = this.sseClient.start('@@/huddles/42/events').pipe(
  catchError((error: unknown) => sseHttpErrorResponse(error).pipe(
    switchMap(response => (response?.error as { code?: string } | null)?.code === 'IdentityKeyInvalid'
      ? this.renewIdentityKey()
      : throwError(() => error)),
  )),
);
```

The stream itself still fails with the `SseResponseError`, also under `withApiServices()`: the reconnection rules (`when`, by default "not an `SseResponseError`") recognize refused responses by it.

## Migrating from 4.x (`EventSource`)

- `start(url, init)` takes `fetch` options instead of `EventSourceInit`: `{ withCredentials: true }` becomes `{ credentials: 'include' }`, and `withBaseInit()` takes `fetch` options too.
- Interceptors run on each connection attempt and handle its messages (`Observable<SseConnectionMessage>`), not the data: `SseInterceptorFn`, `SseNextFn` and `SseInterceptor` have no type parameter anymore. Retry interceptors are no longer needed: use `withSseReconnect()`.
- Streams reconnect by default, so a dropped connection no longer errors the stream.
- The server must answer with `content-type: text/event-stream`, as `EventSource` requires.

## API Reference

| Export | |
| --- | --- |
| `provideSseClient(...features)` | Provides `SseClient` with features |
| `withSseInterceptors(...interceptors)` | Functional interceptors |
| `withApiServices()` | `@@`/`@` URLs, token and refresh of `provideApi()` |
| `withBaseInit(init)` | Default `fetch` options |
| `withSseReconnect(options \| false)` | Default reconnection options |
| `SseClient` | The injectable client: `start()`, `events()`, `connect()`, `state()` |
| `sseStateSignal(url, options?)` | The connection state as a signal |
| `SseInterceptor` | Class-based interceptor interface: `sseIntercept(request, next)` |
| `SSE_INTERCEPTORS` | Multi token for class-based interceptors |
| `SSE_RECONNECT` | Token of the default reconnection options |
| `sseHttpErrorResponse(error)` | A refused stream as an `HttpErrorResponse` with its body, else `null` |
| `SseResponseError` | Re-exported from `@telperion/sse`: the error of a refused stream |
| `SseConnectionMessage`, `SseConnectionState`, `SseConnectionStatus`, `SseInterceptorFn`, `SseNextFn`, `SseRequest`, `SseStateOptions` | Re-exported from `@telperion/sse` |

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-pack/LICENSE) © Telperion Technology
