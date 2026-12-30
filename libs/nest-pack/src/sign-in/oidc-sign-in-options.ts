import type { OidcRelyingParty } from '@telperion/node-utils/oidc/oidc-relying-party';
import type { OidcRequest, OidcSignIn as OidcCompletedSignIn } from '@telperion/node-utils/oidc/oidc-relying-party-options';
import type { Response } from 'express';

/**
 * Why a sign-in ended without one, besides the reasons a product adds with `OidcSignIn.Failed`:
 *
 * - `access_denied`: the person declined at the provider
 * - `expired`: the browser that came back has no such sign-in under way: it took too long, was finished already, or
 *   started in another browser
 * - `failed`: anything else, e.g. the provider can't be reached or its answer can't be trusted; the log says what
 */
export type OidcSignInReason = 'access_denied' | 'expired' | 'failed';

/**
 * What the app carries along from the start of a sign-in to its end, without the names the sign-in uses itself
 */
export type OidcSignInState<State extends object> = State & { readonly [Name in keyof OidcRequest]?: never };

/**
 * The cookie that keeps a sign-in under way in the browser that started it
 */
export interface OidcSignInCookieOptions {
  /**
   * What the cookies' names start with, e.g. `acme_sign_in`. Each sign-in has a cookie of its own (`acme_sign_in.` and a
   * hash), so several tabs can sign in at once
   */
  readonly name: string;

  /** The app's secret, e.g. its `COOKIE_SECRET`; the cookie's key is derived from it */
  readonly secret: string;

  /** What the key is derived for, e.g. `acme sign-in`: another purpose than the app's other uses of the secret */
  readonly purpose: string;

  /**
   * The path of the cookie. Both routes, the one that starts a sign-in and the provider's callback, must be under it
   *
   * @default '/auth'
   */
  readonly path?: string;

  /**
   * How long, in milliseconds, a person has to sign in at the provider
   *
   * @default 600_000 (10 minutes)
   */
  readonly lifetime?: number;
}

/**
 * Options of `OidcSignIn`
 */
export interface OidcSignInOptions<State extends object, Reason extends string> {
  /** The provider, as `OidcRelyingParty` of `@telperion/node-utils/oidc` */
  readonly provider: Pick<OidcRelyingParty, 'newRequest' | 'authorizationUrl' | 'complete' | 'endSessionUrl'>;

  /** The cookie that keeps a sign-in under way */
  readonly cookie: OidcSignInCookieOptions;

  /**
   * What a finished sign-in makes in the app: finds or adds the user and gives them a session or a code. Throw an
   * `OidcSignIn.Failed` to end the sign-in with a reason of the app's own; any other error ends it with `failed`
   *
   * @param signIn The person's verified identity, and the provider's refresh token when it gave one
   * @param state What `start` was given
   * @param response The response, e.g. to set a session cookie; the redirect is sent afterwards
   * @returns Where to send the browser
   */
  readonly finished: (signIn: OidcCompletedSignIn, state: State, response: Response) => string | Promise<string>;

  /**
   * Where to send the browser when a sign-in ends without one, e.g. the login page with the reason
   *
   * @param reason Why, for the page to explain
   * @param state What `start` was given; `null` when the browser has no sign-in under way
   * @param response The response, e.g. to clear a session cookie; the redirect is sent afterwards
   * @returns Where to send the browser
   */
  readonly failed: (reason: OidcSignInReason | Reason, state: State | null, response: Response) => string | Promise<string>;
}
