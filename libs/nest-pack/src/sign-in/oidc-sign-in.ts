import { Logger } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { safeEqual } from '@telperion/node-utils/crypto/safe-equal';
import type { OidcControlledAuthorizationParam, OidcRequest, OidcSignIn as OidcCompletedSignIn } from '@telperion/node-utils/oidc/oidc-relying-party-options';
import type { Request, Response } from 'express';

import type { OidcSignInOptions, OidcSignInReason, OidcSignInState } from './oidc-sign-in-options';
import { SignInCookie } from './sign-in-cookie';

/** A sign-in between the redirect to the provider and its callback: the relying party's values and the app's */
type Pending<State extends object> = OidcRequest & State;

/**
 * #### OIDC Sign-In
 *
 * The browser's way through a sign-in at an OpenID provider, as full-page redirects: to the provider, back to the
 * callback, and into the app. It works with an `OidcRelyingParty` of `@telperion/node-utils/oidc`, which talks to the
 * provider; this class does what is left between the two routes:
 *
 * - keeps the sign-in under way (`state`, `nonce`, the PKCE verifier and what the app carries along) in a sealed cookie
 *   of the browser that started it, for one use. Each sign-in has its own, so several tabs can sign in at once
 * - checks the callback's `state` against it before anything else the callback says is read
 * - ends every failure at `failed` with a reason the app can explain, a provider that can't be reached included, and
 *   logs what went wrong
 *
 * Users, sessions, controllers and rate limits stay in the app: `finished` receives the verified identity and answers
 * where the browser goes. Express only, with `cookie-parser` (`bootstrapService` sets it up), and for providers that answer
 * in the callback's query, not with `response_mode=form_post`: a `SameSite=Lax` cookie does not come along on that.
 *
 * The cookie protects the way up to the callback. An app whose `finished` sends a code to its web app has one more leg,
 * which any browser could finish: bind the code to the browser with `SignInCodes`, as in the example.
 *
 * * * *
 * Example:
 * ```typescript
 * import { OidcSignIn, type SignInChallenge, SignInCodes } from '@telperion/nest-pack/sign-in';
 *
 * const codes = new SignInCodes<{ userId: string; next: string | null }>({ store });
 * const signIn = new OidcSignIn<{ challenge: SignInChallenge; next: string | null }, 'email_missing'>({
 *   provider, // an OidcRelyingParty
 *   cookie: { name: 'acme_sign_in', secret: config.COOKIE_SECRET, purpose: 'acme sign-in' },
 *   finished: async ({ identity }, { challenge, next }) => {
 *     if (!identity.email) {
 *       throw new OidcSignIn.Failed('email_missing');
 *     }
 *     const { id: userId } = await users.signIn(identity);
 *
 *     return `https://app.example.com/auth/callback?${new URLSearchParams(await codes.issue(challenge, { userId, next }))}`;
 *   },
 *   failed: reason => `https://app.example.com/login?error=${reason}`,
 * });
 *
 * @Controller('auth')
 * export class AuthController {
 *   @Get('login')
 *   login(@Query() { challenge, next }: LoginQuery, @Res() response: Response) {
 *     return signIn.start(response, { challenge: SignInCodes.challenge(challenge), next: next ?? null });
 *   }
 *
 *   @Get('callback')
 *   callback(@Req() request: Request, @Res() response: Response) {
 *     return signIn.finish(request, response);
 *   }
 *
 *   @Post('exchange')
 *   async exchange(@Body() { code, verifier }: ExchangeBody) {
 *     const { userId, next } = await codes.redeem({ code, verifier });
 *
 *     return { accessToken: await sessions.start(userId), next };
 *   }
 *
 *   @Get('logout')
 *   logout(@Res() response: Response) {
 *     return signIn.signOut(response, 'https://app.example.com/');
 *   }
 * }
 * ```
 * * * *
 * @typeParam State What the app carries along from {@link OidcSignIn.start} to the end, as JSON: e.g. the page to return
 *   to. It is signed, not encrypted, so the person can read it
 * @typeParam Reason The reasons the app adds with {@link OidcSignIn.Failed}
 */
export class OidcSignIn<State extends object, Reason extends string = never> {
  /** Ends a sign-in with a reason: thrown from `finished`, the reason reaches `failed` */
  static readonly Failed = class OidcSignInFailed<Reason extends string> extends Error {
    override readonly name = 'OidcSignInFailed';

    constructor(readonly reason: Reason) {
      super(reason);
    }
  };

  readonly #options: OidcSignInOptions<State, Reason>;
  readonly #cookie: SignInCookie<Pending<State>>;
  readonly #logger = new Logger(OidcSignIn.name);

  constructor(options: OidcSignInOptions<State, Reason>) {
    this.#options = options;
    this.#cookie = new SignInCookie(options.cookie);
  }

  /**
   * Starts a sign-in: sends the browser to the provider, or where `failed` says when the provider can't be reached
   *
   * @param response The response of the route that starts a sign-in
   * @param state What to carry along to `finished` and `failed`
   * @param params More parameters of the provider's sign-in page for this one, e.g. `{ prompt: 'login' }` to sign in as
   *   someone else
   */
  async start(response: Response, state: OidcSignInState<State>, params: Record<string, string> & { readonly [Name in OidcControlledAuthorizationParam]?: never } = {}): Promise<void> {
    const pending: Pending<State> = { ...state, ...this.#options.provider.newRequest() };
    const url = await this.#options.provider.authorizationUrl(pending).then(
      authorization => {
        Object.entries(params).forEach(([name, value]) => authorization.searchParams.set(name, value));
        this.#cookie.set(response, pending);

        return authorization.href;
      },
      (error: unknown) => this.#failed(error, state, response),
    );

    response.redirect(url);
  }

  /**
   * Finishes a sign-in at the provider's callback: sends the browser where `finished` or `failed` says
   *
   * @param request The callback's request
   * @param response The callback's response
   */
  async finish(request: Request, response: Response): Promise<void> {
    const pending = this.#cookie.take(request, response, OidcSignIn.#text(request.query['state']) ?? '');
    const state = pending && OidcSignIn.#stateOf(pending);
    const url = await this.#complete(request, pending)
      .then(signIn => this.#options.finished(signIn, state as State, response))
      .catch((error: unknown) => this.#failed(error, state, response));

    response.redirect(url);
  }

  /**
   * Ends the provider's session too: sends the browser to the provider's sign-out, which sends it back to the app. End
   * the app's own session before
   *
   * @param response The response of the sign-out route
   * @param homeUrl Where the provider sends the browser back to, registered there
   * @param unavailableUrl Where to send the browser when the provider has no sign-out or can't be reached, so its
   *   session stays (default: `homeUrl`)
   */
  async signOut(response: Response, homeUrl: string, unavailableUrl = homeUrl): Promise<void> {
    const url = await this.#options.provider.endSessionUrl(homeUrl).catch((error: unknown) => {
      this.#logger.warn(`Sign-out at the provider failed: ${describeError(error)}`);

      return null;
    });

    response.redirect(url?.href ?? unavailableUrl);
  }

  /** What the provider says about the person, once the callback proves to be of the browser's own sign-in */
  async #complete({ query }: Request, pending: Pending<State> | null): Promise<OidcCompletedSignIn> {
    const [state, error, code, issuer] = ['state', 'error', 'code', 'iss'].map(name => OidcSignIn.#text(query[name]));

    if (!pending || !state || !safeEqual(state, pending.state)) {
      throw new OidcSignIn.Failed<OidcSignInReason>('expired');
    }

    if (error !== undefined || !code) {
      throw error === 'access_denied' ? new OidcSignIn.Failed<OidcSignInReason>('access_denied') : new Error(`The provider answered ${error === undefined ? 'without a code' : JSON.stringify(error)}`);
    }

    return this.#options.provider.complete(code, pending, issuer);
  }

  /** Logs why a sign-in ended, and answers where the browser goes */
  #failed(error: unknown, state: State | null, response: Response): string | Promise<string> {
    this.#logger.warn(`Sign-in failed: ${describeError(error)}`);

    return this.#options.failed(error instanceof OidcSignIn.Failed ? (error.reason as OidcSignInReason | Reason) : 'failed', state, response);
  }

  /** The app's part of a sign-in under way */
  static #stateOf<State extends object>({ state: _state, nonce: _nonce, codeVerifier: _codeVerifier, ...own }: Pending<State>): State {
    return own as unknown as State;
  }

  /** A query parameter given once; a repeated one arrives as an array and counts as missing */
  static #text(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
  }
}
