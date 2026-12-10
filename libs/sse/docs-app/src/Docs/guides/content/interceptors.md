## Every attempt, reconnections included

Interceptors run in order on every connection attempt. Each gets the request (`url`, `init`, `lastEventId`) and `next`, and returns the attempt's messages. So an interceptor can:

- change the request: add a header, rewrite the URL
- wait for something first, e.g. a token
- map the attempt's messages and errors

```ts
import { type SseInterceptorFn, SseClient } from '@telperion/sse';
import { switchMap, take } from 'rxjs';

const auth: SseInterceptorFn = (request, next) =>
  accessToken$.pipe(
    take(1),
    switchMap(token =>
      next({ ...request, init: { ...request.init, headers: { ...request.init.headers, authorization: `Bearer ${token}` } } }),
    ),
  );

const client = new SseClient({ interceptors: [auth] });
```

Because the interceptor runs again on each reconnection, a long-lived stream always sends the current token, not the one it started with. The token stays out of the URL, where it would end up in server logs.

## Refreshing on 401

By default a refused response (`SseResponseError`) ends the stream. Let a 401 heal with `when`, and have the interceptor refresh the token when it sees one:

```ts
const auth: SseInterceptorFn = (request, next) =>
  token$.pipe(
    take(1),
    switchMap(token => next(withBearer(request, token))),
    tap({ error: error => error instanceof SseResponseError && error.status === 401 && refreshes$.next() }),
  );

const client = new SseClient({
  interceptors: [auth],
  reconnect: { when: error => !(error instanceof SseResponseError) || error.status === 401, count: 3 },
});
```

## Live demo

The lab starts with a stale token. The server refuses it, the interceptor takes a fresh one, and the next attempt streams. The server ends the response when the token expires after 4 seconds, and the cycle starts again. Look at the `Authorization` header of each request.

<!-- demo: interceptors -->
