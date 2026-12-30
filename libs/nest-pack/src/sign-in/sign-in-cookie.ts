import { minutes } from '@telperion/js-utils/time';
import { deriveKey } from '@telperion/node-utils/crypto/derive-key';
import { HmacSeal } from '@telperion/node-utils/crypto/hmac-seal';
import { sha256 } from '@telperion/node-utils/crypto/sha256';
import type { CookieOptions, Request, Response } from 'express';

import type { OidcSignInCookieOptions } from './oidc-sign-in-options';

/**
 * Keeps each sign-in under way in a sealed cookie of its own, so only the browser that started it can finish it (no
 * login CSRF), several tabs can sign in at once, and nothing is stored on the server for one that never finishes.
 * `SameSite=Lax`: it comes along when the provider redirects back.
 *
 * Internal to this package: not exported.
 */
export class SignInCookie<Pending extends { readonly state: string }> {
  static readonly #LIFETIME = minutes(10);
  /** Characters all sign-in cookies together may take of a request's header: many proxies refuse a header over 8 KB */
  static readonly #ROOM = 4096;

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

  /** Keeps a sign-in, and drops the oldest ones nobody finished when they take too much room */
  set(response: Response, pending: Pending): void {
    const name = this.#nameOf(pending.state);
    const sealed = this.#seal.seal(pending, { expiresIn: this.#lifetime });

    this.#leftovers(response.req, SignInCookie.#sizeOf([name, sealed])).forEach(leftover => response.clearCookie(leftover, this.#options));
    response.cookie(name, sealed, { ...this.#options, maxAge: this.#lifetime });
  }

  /**
   * The sign-in of a callback's `state`, or `null` when its cookie is missing, altered or expired. The cookie is gone
   * afterwards; those of other sign-ins stay
   */
  take(request: Request, response: Response, state: string): Pending | null {
    const name = this.#nameOf(state);
    response.clearCookie(name, this.#options);

    return this.#seal.open<Pending>(SignInCookie.#cookiesOf(request)[name]);
  }

  /** The sign-ins that don't fit next to a new one of the given size. Browsers send the oldest cookie first */
  #leftovers(request: Request, needed: number): string[] {
    const newestFirst = Object.entries(SignInCookie.#cookiesOf(request))
      .filter(([name]) => name.startsWith(`${this.#name}.`))
      .reverse();

    return newestFirst
      .filter((_, index) => newestFirst.slice(0, index + 1).reduce((size, cookie) => size + SignInCookie.#sizeOf(cookie), needed) > SignInCookie.#ROOM)
      .map(([name]) => name);
  }

  /** Hashed, as a callback's `state` comes from the address: whatever it holds, the name is a valid one of ours */
  #nameOf(state: string): string {
    return `${this.#name}.${sha256(state, 'base64url').slice(0, 16)}`;
  }

  static #cookiesOf(request: Request): Readonly<Record<string, string | undefined>> {
    return (request.cookies as Record<string, string> | undefined) ?? {};
  }

  /** As in the header: `name=value; ` */
  static #sizeOf([name, value = '']: readonly [string, string | undefined]): number {
    return name.length + value.length + 3;
  }
}
