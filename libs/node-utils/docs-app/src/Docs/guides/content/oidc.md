A minimal OpenID Connect relying party for any standard provider: sign people in with an identity provider, or federate one provider to another.

- Authorization code flow with PKCE (`S256`), `state` and `nonce`; `client_secret_basic` at the token endpoint, or `client_secret_post` (`clientAuth`)
- ID tokens verified against the provider's JWKS: signature (RS256, ES256, PS256), `iss`, `aud`, `exp` (required) and `nonce`, and never an access token (`typ: at+jwt`); the callback's `iss` is checked too (RFC 9207)
- `refresh` re-reads the profile from a new ID token or the userinfo endpoint and tells a refused refresh token (`OidcRelyingParty.Rejected`, `invalid_grant`) apart from other failures (`OidcRelyingParty.Failure`)
- `revoke` (RFC 7009) and `endSessionUrl` (RP-Initiated Logout, when `providerLogout` is on)
- The discovery document (`<issuerUrl>/.well-known/openid-configuration`) is fetched on first use and cached; its `issuer` must equal `issuerUrl`. A failed fetch is retried on the next call.
- `endpoints` completes or replaces what the discovery document says, for a provider whose document leaves an endpoint out
- `claims` maps the profile: which claims hold the email, the name and the photo URL (`picture` by default; only `https` URLs count), and whether a missing `email_verified` counts as verified (`trustEmail`, e.g. for a company directory; an explicit `false` never does). `email_verified` may be a boolean or the string `"true"` / `"false"`.
- `clientSecret` may renew (a function or an Observable, e.g. `ClientSecretJwt.renewed` for providers that want a signed JWT, like Sign in with Apple), and `authorizationParams` adds parameters to the authorization URL (e.g. `response_mode=form_post`)

```typescript
import { OidcRelyingParty } from '@telperion/node-utils/oidc';

const rp = new OidcRelyingParty({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-app',
  clientSecret: env.OIDC_CLIENT_SECRET,
  scope: 'openid email profile offline_access',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/callback',
  logger: new Logger('Oidc'), // Nest's Logger, console, or nothing
});

// Sign-in: keep the request between the redirect and the callback (e.g. in an HmacSeal cookie)
const request = rp.newRequest();
redirect((await rp.authorizationUrl(request)).href);

// Callback: check `state` against the kept request first
const { identity, refreshToken } = await rp.complete(query.code, request, query.iss);
// identity: { issuer, subject, email, emailVerified, name }
```

#### Providers with an incomplete discovery document

Some providers publish a discovery document without a `token_endpoint`, or expect the client secret in the request body instead of an `Authorization` header. Both are configuration:

```typescript
const rp = new OidcRelyingParty({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-app',
  clientSecret: env.OIDC_CLIENT_SECRET,
  scope: 'openid email',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/callback',
  endpoints: { token: 'https://api.example.com/oauth/token' },
  clientAuth: 'client_secret_post',
});
```

| Option | Default | Description |
| --- | --- | --- |
| `endpoints` | `{}` | `authorization`, `token`, `jwks`, `userinfo`, `endSession`, `revocation`: each replaces the discovery document's endpoint of that kind; the ones left out stay as discovered. The issuer always comes from the document. |
| `clientAuth` | `'client_secret_basic'` | How the client id and secret are sent on code exchange, refresh and revocation: `client_secret_basic` in an `Authorization: Basic` header, `client_secret_post` as `client_id` and `client_secret` in the form body with no `Authorization` header |

Discovery still has to answer with the `issuer`, and without a required endpoint (authorization, token, JWKS) from either source every call fails with an `OidcRelyingParty.Failure` that names what is missing. Every check stays in place: `state` is the caller's, and `nonce`, `iss`, `aud`, the signature and PKCE are verified as for any provider. The requests to the token endpoint are form POSTs.

#### Renewing client secrets and extra authorization parameters

`clientSecret` takes a fixed string, a function (`() => string | Promise<string>`, called for every request) or an Observable (every request takes its first value, so it should replay the current secret, e.g. with `shareReplay(1)`). Every request that authenticates the client reads it again: code exchange, refresh and revocation. A secret that fails, or doesn't come within ten seconds, fails the request with an `OidcRelyingParty.Failure` (`Client secret unavailable: ...`); `revoke` logs it.

`authorizationParams` adds parameters to the authorization URL, e.g. `{ response_mode: 'form_post' }` or `{ prompt: 'select_account' }`. The parameters the relying party sets itself (`response_type`, `client_id`, `redirect_uri`, `scope`, `state`, `nonce`, `code_challenge`, `code_challenge_method`) cannot be set there: the constructor throws a `TypeError` naming them, so a misconfiguration shows at startup instead of weakening a check.

`email_verified` counts as a boolean or as the string `"true"` / `"false"` (Apple sends strings at times). Any other value counts as unverified, even with `trustEmail`, which covers only a missing claim.

#### Client secret JWTs (Sign in with Apple)

Some providers want the client to sign its secret itself: a short-lived JWT instead of a fixed value. `ClientSecretJwt.renewed(options)` is an Observable of the current secret that plugs into `clientSecret`: the first request signs one, the next ones reuse it while it has more than `renewBefore` left, and then a new one is signed. All requests share one signing, and a key that cannot sign fails that attempt only; the next request tries again. `ClientSecretJwt.sign(options, now?)` signs one secret.

| Option | Default | Description |
| --- | --- | --- |
| `issuer` | | The JWT's `iss` |
| `subject` | | The JWT's `sub`: the client id the secret goes with |
| `audience` | | The JWT's `aud`: the provider |
| `keyId` | | The header's `kid` |
| `privateKey` | | The PKCS #8 PEM (`-----BEGIN PRIVATE KEY-----`), with real or `\n`-escaped line breaks, or that PEM base64-encoded |
| `algorithm` | `'ES256'` | The JWS algorithm of the key |
| `lifetime` | one day | Milliseconds one secret is valid (`exp` - `iat`) |
| `renewBefore` | twelve hours | Milliseconds before its expiry a secret is replaced; more than 0 and less than `lifetime`, otherwise `renewed` throws a `RangeError` |
| `scheduler` | `asyncScheduler` | Gives the time and schedules the renewals |

Sign in with Apple: the team id is the `iss`, the Services ID is both the `sub` and the `clientId`, `https://appleid.apple.com` is the `aud`, the key is the `.p8` file of a Sign in with Apple key and its key id the `kid`. Apple accepts secrets valid for at most six months. Apple posts the callback (`response_mode=form_post` when the scope asks for the email or the name), sends `email_verified` as a string at times, and takes the client in the form body:

```typescript
import { ClientSecretJwt, OidcRelyingParty } from '@telperion/node-utils/oidc';

const rp = new OidcRelyingParty({
  issuerUrl: 'https://appleid.apple.com',
  clientId: env.APPLE_SERVICES_ID,
  clientSecret: ClientSecretJwt.renewed({
    issuer: env.APPLE_TEAM_ID,
    subject: env.APPLE_SERVICES_ID,
    audience: 'https://appleid.apple.com',
    keyId: env.APPLE_KEY_ID,
    privateKey: env.APPLE_PRIVATE_KEY,
  }),
  clientAuth: 'client_secret_post',
  authorizationParams: { response_mode: 'form_post' },
  scope: 'openid email name',
  claims: { email: 'email', name: 'name', trustEmail: false },
  redirectUri: 'https://app.example.com/auth/apple/callback',
});
```

#### ID tokens from a native app

A native app is a public client: it signs in at the provider itself (PKCE, no secret) and sends the ID token to its API, which verifies it once and starts its own session. `OidcIdTokenVerifier` makes the relying party's checks on such a token and answers the same identity as `complete`. It needs no client secret, redirect URI or scope.

```typescript
import { OidcIdTokenVerifier } from '@telperion/node-utils/oidc';

const verifier = new OidcIdTokenVerifier({
  issuerUrl: 'https://id.example.com',
  clientId: 'my-mobile-app', // the app's own client id: the token's `aud`
  claims: { email: 'email', name: 'name', trustEmail: false },
});

// 1. The app asks the API for a nonce, which the API stores with a short expiry, and signs in with it
// 2. The app sends the ID token
const identity = await verifier.verify(body.idToken, nonce => nonces.consume(nonce));
// identity: { issuer, subject, email, emailVerified, name, picture }
```

- The second argument gets the token's nonce, uses it up and answers whether it was valid: a boolean, a Promise or an Observable. Look the nonce up and delete it in one atomic step (e.g. `DELETE ... WHERE nonce = $1 AND expires_at > now() RETURNING nonce`), so that two requests with the same token can't both pass. When the expected nonce is already known, compare it: `nonce => nonce === expected`.
- It is called last, so a token that fails another check costs no nonce. An error it throws (e.g. the database is down) is passed on as it is.
- Everything else fails as `OidcIdTokenVerifier.Failure`, the same class as `OidcRelyingParty.Failure`: signature, `iss`, `aud`, a missing or past `exp`, a missing `sub` or nonce, or a provider that can't be reached.
- `typ: at+jwt` marks an access token and is refused; a missing `typ` is fine. A provider that marks its access tokens as plain `JWT` can't be told apart this way: there only `aud` and the nonce protect.
- ID tokens refreshed by the app have no nonce and are refused.
- `endpoints: { jwks }`, `fetch` and `logger` work as for `OidcRelyingParty`.

`fetch` replaces the global `fetch` for every request to the provider, the JWKS included, e.g. with a `publicOnlyConnector` dispatcher when the issuer comes from user input. Requires `jose` 6 and `rxjs` 7 (optional peer dependencies).
