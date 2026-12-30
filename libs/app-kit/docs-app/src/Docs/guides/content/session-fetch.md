## fetch with a session

`sessionFetch` makes a function that is called like `fetch`. It adds the access token, renews the session and sends the request once more when the server does not accept it.

```ts
import { sessionFetch } from '@telperion/app-kit/session/http';

const api = sessionFetch(session, { token: grant => grant.accessToken });

const response = await api('/api/members');
```

- It resolves with the last answer, whatever its status, as `fetch` does.
- It rejects as `fetch` does, and when the session cannot be renewed now.
- A body is sent again as it was.
- Without a session the request goes out without a token.

The token goes out with every request, so use it for your own API only.

## Options

| Option | |
| --- | --- |
| `token` | the access token in the data, sent as `Authorization: Bearer …`; leave it out when a cookie carries it |
| `readRefusal` | what a failed answer says about the session; by default status 401 is about it |
| `fetch` | sends a request; by default the global `fetch` |

## What an answer says: readRefusal

It gets the `status`, the JSON `body` and its `code`, and answers with `'session'`, the name of a [facet](/app-kit/guides/session-facets), or `undefined` when the failure has nothing to do with the session:

```ts
const api = sessionFetch(session, {
  token: grant => grant.accessToken,
  readRefusal: ({ status, code }) =>
    code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined,
});
```

`'session'` renews and sends again. A facet's name sets that facet to `null` and sends nothing again.

## Angular

[`@telperion/ng-pack/session`](/ng-pack/session) has the state as a signal, route guards that wait until the session is known, and an interceptor that does for `HttpClient` what `sessionFetch` does for `fetch`:

```ts
import { sessionGuard, sessionInterceptor } from '@telperion/ng-pack/session';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter([
      { path: '', component: HomePage, canActivate: [sessionGuard(session, { otherwise: '/sign-in' })] },
    ]),
    provideHttpClient(withInterceptors([
      sessionInterceptor(request => (request.url.startsWith('/api/') ? session : null), { token: grant => grant.accessToken }),
    ])),
  ],
};
```

## React

[`useSession`](/react-utils/hooks/session.hook) of `@telperion/react-utils` is the state for the render. The methods stay on the session:

```tsx
import { useSession } from '@telperion/react-utils/hooks/session.hook';

function App() {
  const account = useSession(session);

  if (account.status === 'unknown') return <Splash error={account.error} onRetry={session.retry} />;

  return account.status === 'active' ? <Home user={account.data.user} /> : <SignIn ended={account.ended} />;
}
```
