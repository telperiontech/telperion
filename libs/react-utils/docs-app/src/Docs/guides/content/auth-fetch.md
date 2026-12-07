## Tokens from a provider

`AuthFetchProvider` holds the current bearer token. `useAuthFetch` and `useAuthAutoFetch` work as `useFetch` and `useAutoFetch` do, and add `Authorization: Bearer <token>` to every request.

```tsx
import AuthFetchProvider from '@telperion/react-utils/hooks/auth-fetch/AuthFetch.context';
import { useAuthFetch } from '@telperion/react-utils/hooks/auth-fetch/auth-fetch.hook';

<AuthFetchProvider token={token} refreshTokens={refreshTokens}>
  <App />
</AuthFetchProvider>

// Anywhere below it
const loadProfile = useAuthFetch<Profile>('/api/profile');
const profile = await loadProfile({});
```

## Refreshing an expired token

When a request fails and `isTokenExpiredError` says the token expired (by default, a 401 or 403 response), the hook calls `refreshTokens`, then sends the request once more with the token it resolves with. Without `refreshTokens`, the error reaches the caller as it is.

`refreshTokens` is yours: call your token endpoint, keep the new token where the provider reads it (state, a store), and resolve with it. The provider makes sure it runs once at a time: requests that fail together all wait for the same refresh (see `useExistingPromiseCall`).

<!-- demo: auth -->

The demo starts with an expired token. Three widgets load the profile at once: the server log shows three 401s, one `POST token`, then the three requests again with the new token. Tokens of the demo API expire after 10 seconds, so wait, or expire it yourself, and load again.

## Which errors mean an expired token

Pass `isTokenExpiredError` when your API answers expired tokens differently, for example with a 400 and an error code in the body. It receives the rejected `Response` and may be async.

```tsx
<AuthFetchProvider
  token={token}
  refreshTokens={refreshTokens}
  isTokenExpiredError={async (response) => response.status === 400 && (await response.clone().json()).code === 'token_expired'}
>
```
