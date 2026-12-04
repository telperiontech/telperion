## @telperion/ng-pack/sse-client

In Angular apps, [`@telperion/ng-pack/sse-client`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/sse-client) provides this client through dependency injection. It is the same `SseClient`, configured from providers, and its interceptors run inside the injection context, so they can `inject()`.

```ts
import { provideSseClient, withSseInterceptors, withSseReconnect } from '@telperion/ng-pack/sse-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSseClient(
      withSseInterceptors(authInterceptor),
      withSseReconnect({ count: 10 }),
    ),
  ],
};
```

```ts
export const authInterceptor: SseInterceptorFn = (request, next) =>
  inject(Session).accessToken$.pipe(
    take(1),
    switchMap(token => next({ ...request, init: { ...request.init, headers: { ...request.init.headers, authorization: `Bearer ${token}` } } })),
  );
```

```ts
@Component({
  template: `@if (update$ | async; as update) { {{ update.symbol }}: {{ update.price }} }`,
  imports: [AsyncPipe],
})
export class StockTicker {
  update$ = inject(SseClient).start('/api/stocks').pipe(map(data => JSON.parse(data) as StockUpdate));
}
```

It adds what Angular apps need on top:

- `start()`: the `data` of `message` events, next to `events()` and `connect()`
- class-based interceptors through `SSE_INTERCEPTORS`, so one class can serve `HttpClient` and `SseClient`
- `withBaseInit()` for `fetch` options of every stream, and `withApiServices()` for `provideApi()` URLs with the shared token refresh
- `sseHttpErrorResponse()`, which reads a refused stream as an `HttpErrorResponse`

See its README for the details.
