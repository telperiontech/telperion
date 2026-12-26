## The two redirects

`OidcSignIn` is the browser's way through a sign-in at an OpenID provider, as full-page redirects: to the provider, back to the callback, and into the app. `OidcRelyingParty` of `@telperion/node-utils/oidc` talks to the provider; this class does what is left between the two routes:

- keeps the sign-in under way (`state`, `nonce`, the PKCE verifier and what the app carries along) in a sealed cookie, `HttpOnly`, `Secure` and `SameSite=Lax`, for one use: only the browser that started a sign-in can finish it, and nothing is stored on the server
- checks the callback's `state` before it reads anything else the callback says
- ends every failure at `failed` with a reason the app can explain, a provider that can't be reached included, and logs what went wrong

Users, sessions, controllers, rate limits and API docs stay in the app.

```typescript
import { OidcSignIn } from '@telperion/nest-pack/sign-in';
import { OidcRelyingParty } from '@telperion/node-utils/oidc';

// What the app carries along, and the reasons of its own
export class SignIn extends OidcSignIn<{ next: string | null }, 'email_missing'> {}

const signInProvider = {
  provide: SignIn,
  inject: [AppConfig, OidcRelyingParty, UsersService, SessionsService],
  useFactory: (config: AppConfig, provider: OidcRelyingParty, users: UsersService, sessions: SessionsService) =>
    new SignIn({
      provider,
      cookie: { name: 'acme_sign_in', secret: config.cookieSecret, purpose: 'acme sign-in' },
      finished: async ({ identity }, { next }) => {
        if (!identity.email) {
          throw new OidcSignIn.Failed('email_missing');
        }
        const user = await users.signIn(identity);

        return `https://app.example.com/welcome?code=${await sessions.issueCode(user, next)}`;
      },
      failed: reason => `https://app.example.com/login?error=${reason}`,
    }),
};

@Controller('auth')
export class AuthController {
  constructor(private readonly signIn: SignIn) {}

  @Get('login')
  login(@Query() { next }: LoginQuery, @Res() response: Response) {
    return this.signIn.start(response, { next: next ?? null });
  }

  @Get('callback')
  callback(@Req() request: Request, @Res() response: Response) {
    return this.signIn.finish(request, response);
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

## Reasons

| Reason | When |
| --- | --- |
| `access_denied` | The person declined at the provider |
| `expired` | The browser has no such sign-in under way: it took longer than `cookie.lifetime` (default 10 minutes), was finished already, or started in another browser. `failed` gets `null` as the state when the cookie is gone |
| `failed` | Anything else, e.g. the provider can't be reached or its answer can't be trusted; the log says what |
| your own | `finished` threw an `OidcSignIn.Failed` with it |

The cookie's `path` (default `'/auth'`) must cover both routes. Requires Express with `cookie-parser` (`bootstrapService` sets it up), and a provider that answers in the callback's query: a `SameSite=Lax` cookie does not come along on `response_mode=form_post`. For tests, `TestOidcProvider` of `@telperion/node-utils/testing/oidc` signs people in without a browser.
