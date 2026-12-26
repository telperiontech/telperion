import { minutes } from '@telperion/js-utils/time';
import { deriveKey } from '@telperion/node-utils/crypto/derive-key';
import { HmacSeal } from '@telperion/node-utils/crypto/hmac-seal';
import type { CookieOptions, Request, Response } from 'express';

import type { OidcSignInCookieOptions } from './oidc-sign-in-options';

/**
 * Keeps a sign-in under way in a sealed cookie, so only the browser that started it can finish it (no login CSRF) and
 * nothing is stored on the server for one that never finishes. `SameSite=Lax`: it comes along when the provider
 * redirects back.
 *
 * Internal to this package: not exported.
 */
export class SignInCookie<Pending extends object> {
  static readonly #LIFETIME = minutes(10);

  readonly #name: string;
  readonly #lifetime: number;
  readonly #options: CookieOptions;
  readonly #seal: HmacSeal;

  constructor({ name, secret, purpose, path = '/auth', lifetime = SignInCookie.#LIFETIME }: OidcSignInCookieOptions) {
    this.#name = name;
    this.#lifetime = lifetime;
    this.#options = { httpOnly: true, secure: true, sameSite: 'lax', path };
    this.#seal = new HmacSeal(deriveKey(secret, purpose));
  }

  set(response: Response, pending: Pending): void {
    response.cookie(this.#name, this.#seal.seal(pending, { expiresIn: this.#lifetime }), { ...this.#options, maxAge: this.#lifetime });
  }

  /** The sign-in under way, or `null` when the cookie is missing, altered or expired. The cookie is gone afterwards */
  take(request: Request, response: Response): Pending | null {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    response.clearCookie(this.#name, this.#options);

    return this.#seal.open<Pending>(cookies?.[this.#name]);
  }
}
