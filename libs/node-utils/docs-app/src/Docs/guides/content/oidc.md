A minimal OpenID Connect relying party for any standard provider: sign people in with an identity provider, or federate one provider to another.

- Authorization code flow with PKCE (`S256`), `state` and `nonce`; `client_secret_basic` at the token endpoint
- ID tokens verified against the provider's JWKS: signature (RS256, ES256, PS256), `iss`, `aud`, `exp` and `nonce`; the callback's `iss` is checked too (RFC 9207)
- `refresh` re-reads the profile from a new ID token or the userinfo endpoint and tells a refused refresh token (`OidcRelyingParty.Rejected`, `invalid_grant`) apart from other failures (`OidcRelyingParty.Failure`)
- `revoke` (RFC 7009) and `endSessionUrl` (RP-Initiated Logout, when `providerLogout` is on)
- The discovery document (`<issuerUrl>/.well-known/openid-configuration`) is fetched on first use and cached; its `issuer` must equal `issuerUrl`. A failed fetch is retried on the next call.
- `claims` maps the profile: which claims hold the email, the name and the photo URL (`picture` by default; only `https` URLs count), and whether a missing `email_verified` counts as verified (`trustEmail`, e.g. for a company directory; an explicit `false` never does)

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

`fetch` replaces the global `fetch` for every request to the provider, the JWKS included, e.g. with a `publicOnlyConnector` dispatcher when the issuer comes from user input. Requires `jose` 6 (optional peer dependency).
