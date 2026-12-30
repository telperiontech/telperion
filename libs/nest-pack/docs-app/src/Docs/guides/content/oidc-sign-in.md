## The two redirects

`OidcSignIn` is the browser's way through a sign-in at an OpenID provider, as full-page redirects: to the provider, back to the callback, and into the app. `OidcRelyingParty` of `@telperion/node-utils/oidc` talks to the provider; this class does what is left between the two routes:

- keeps the sign-in under way (`state`, `nonce`, the PKCE verifier and what the app carries along) in a sealed cookie, `HttpOnly`, `Secure` and `SameSite=Lax`, for one use: only the browser that started a sign-in can finish it, and nothing is stored on the server. Each sign-in has its own cookie, so several tabs can sign in at once
- checks the callback's `state` before it reads anything else the callback says
- ends every failure at `failed` with a reason the app can explain, a provider that can't be reached included, and logs what went wrong

Users, sessions, controllers, rate limits and API docs stay in the app.

```typescript
import { OidcSignIn, type SignInChallenge, SignInCodes } from '@telperion/nest-pack/sign-in';
import { OidcRelyingParty } from '@telperion/node-utils/oidc';

// What the app carries along, and the reasons of its own
export class SignIn extends OidcSignIn<{ challenge: SignInChallenge; next: string | null }, 'email_missing'> {}

// What a code for the web app is worth
export class Codes extends SignInCodes<{ userId: string; next: string | null }> {}

const signInProvider = {
  provide: SignIn,
  inject: [AppConfig, OidcRelyingParty, UsersService, Codes],
  useFactory: (config: AppConfig, provider: OidcRelyingParty, users: UsersService, codes: Codes) =>
    new SignIn({
      provider,
      cookie: { name: 'acme_sign_in', secret: config.cookieSecret, purpose: 'acme sign-in' },
      finished: async ({ identity }, { challenge, next }) => {
        if (!identity.email) {
          throw new OidcSignIn.Failed('email_missing');
        }
        const { id: userId } = await users.signIn(identity);

        return `https://app.example.com/auth/callback?${new URLSearchParams(await codes.issue(challenge, { userId, next }))}`;
      },
      failed: reason => `https://app.example.com/login?error=${reason}`,
    }),
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly signIn: SignIn,
    private readonly codes: Codes,
    private readonly sessions: SessionsService,
  ) {}

  @Get('login')
  login(@Query() { challenge, next }: LoginQuery, @Res() response: Response) {
    return this.signIn.start(response, { challenge: SignInCodes.challenge(challenge), next: next ?? null });
  }

  @Get('callback')
  callback(@Req() request: Request, @Res() response: Response) {
    return this.signIn.finish(request, response);
  }

  @Post('exchange')
  async exchange(@Body() { code, verifier }: ExchangeBody) {
    const { userId, next } = await this.codes.redeem({ code, verifier });

    return { accessToken: await this.sessions.start(userId), next };
  }

  @Get('logout')
  logout(@Res() response: Response) {
    return this.signIn.signOut(response, 'https://app.example.com/');
  }
}
```

- `start(response, state, params?)`: sends the browser to the provider. `state` is what `finished` and `failed` get back, as JSON; it is signed, not encrypted. Check a `next` page before you redirect to it: it comes from the URL. `params` adds parameters to the provider's page for this sign-in, e.g. `{ prompt: 'login' }` to sign in as someone else
- `finish(request, response)`: the provider's callback. Exchanges the code and verifies the identity, then sends the browser where `finished` says
- `signOut(response, homeUrl, unavailableUrl = homeUrl)`: sends the browser to the provider's sign-out, which sends it back to `homeUrl`; to `unavailableUrl` when the provider has none or can't be reached. The relying party needs `providerLogout: true`, and the app ends its own session before

`finished` and `failed` also receive the response, e.g. to set or clear a session cookie; the redirect is sent after them.

## A code for the web app

A web app that keeps its own session gets it with a single-use code: `finished` puts the code in the web app's address, and the web app posts it back. The cookie does not cover this last leg. A code alone signs in whoever opens the address, so somebody could finish a sign-in of their own and send the unopened link to another person, who then works in the sender's account (login CSRF).

`SignInCodes` binds the code to the browser that began the sign-in, as in PKCE:

1. The web app makes a random `verifier`, keeps it, and opens `/auth/login?challenge=…` with its SHA-256 as base64url
2. `SignInCodes.challenge(value)` checks the challenge, with a **400** for a missing or malformed one. `issue` takes only a checked challenge, also in the types
3. `issue(challenge, grant)` stores the hash of a new code and answers `{ code, challenge }`, the query of the web app's address. The challenge tells the web app which verifier to use when several tabs sign in at once
4. `redeem({ code, verifier })` answers the grant, once. It answers **401** for an unknown, used or expired code and for another browser's verifier, always with the same message; a wrong verifier spends the code too. A missing or malformed value is a **400** and spends nothing

The challenge is a hash and may be in an address. The verifier must never be in an address or a log.

The app keeps the codes, in a `store` of two methods:

```typescript
const codes = new Codes({
  store: {
    add: code => repository.insert(code), // { codeHash, challenge, grant, expiresAt }
    // Deleting spends the code: of two requests at once, only one deletes a row
    take: async codeHash => {
      const code = await repository.findOneBy({ codeHash });
      const { affected } = await repository.delete({ codeHash });

      return affected === 1 ? code : null;
    },
  },
  lifetime: 60_000, // the default
});
```

`take` must give a code to one caller only, so a read followed by a delete is not enough by itself: count the deleted rows, or use `DELETE … RETURNING`. Codes nobody redeems stay in the store: delete the ones past `expiresAt` from time to time.

An app that sets a session cookie in `finished` hands out no code and needs none of this.

## Reasons

| Reason | When |
| --- | --- |
| `access_denied` | The person declined at the provider |
| `expired` | The browser has no such sign-in under way: it took longer than `cookie.lifetime` (default 10 minutes), was finished already, or started in another browser. `failed` gets `null` as the state when the cookie is gone |
| `failed` | Anything else, e.g. the provider can't be reached or its answer can't be trusted; the log says what |
| your own | `finished` threw an `OidcSignIn.Failed` with it |

The cookie's `path` (default `'/auth'`) must cover both routes. Requires Express with `cookie-parser` (`bootstrapService` sets it up), and a provider that answers in the callback's query: a `SameSite=Lax` cookie does not come along on `response_mode=form_post`. For tests, `TestOidcProvider` of `@telperion/node-utils/testing/oidc` signs people in without a browser.
