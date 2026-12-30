import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { minutes } from '@telperion/js-utils/time';
import { pkceChallenge, randomToken, safeEqual, sha256 } from '@telperion/node-utils/crypto';

import type { RedeemSignInCode, SignInChallenge, SignInCodesOptions, SignInCodeStore } from './sign-in-codes-options';

/**
 * #### Sign-In Codes
 *
 * The last leg of a sign-in whose web app keeps its own session: the API ends the sign-in at an address of the web app
 * with a single-use code, and the web app redeems the code for a session.
 *
 * A code alone signs in whoever opens the address, so somebody could finish a sign-in of their own and send the
 * unopened link to another person, who then works in the sender's account (login CSRF). So a code belongs to the
 * browser that began the sign-in, as in PKCE:
 *
 * 1. The web app makes a random `verifier`, keeps it, and starts the sign-in with its SHA-256, the `challenge`
 * 2. The login route checks the challenge ({@link SignInCodes.challenge}) and carries it along
 * 3. {@link SignInCodes.issue} makes the code. The web app gets it together with the challenge, which tells it which
 *    verifier to use when several tabs sign in at once
 * 4. The web app posts the code and the verifier, and {@link SignInCodes.redeem} answers what the code is worth
 *
 * The challenge is a hash and may be in an address. The verifier must never be in an address or a log.
 *
 * The app keeps the codes, through a `store` of two methods. An app that ends its sign-ins with a session cookie set in
 * `finished` has no code, and needs none of this.
 *
 * * * *
 * Example:
 * ```typescript
 * import { SignInCodes } from '@telperion/nest-pack/sign-in';
 *
 * const codes = new SignInCodes<{ userId: string; next: string | null }>({
 *   store: {
 *     add: code => repository.insert(code),
 *     // Deleting spends the code: of two requests at once, only one deletes a row
 *     take: async codeHash => {
 *       const code = await repository.findOneBy({ codeHash });
 *       const { affected } = await repository.delete({ codeHash });
 *
 *       return affected === 1 ? code : null;
 *     },
 *   },
 * });
 *
 * // GET /auth/login?challenge=…
 * signIn.start(response, { challenge: SignInCodes.challenge(query.challenge) });
 *
 * // `finished` of the OidcSignIn
 * const query = new URLSearchParams(await codes.issue(challenge, { userId: user.id, next }));
 * return `https://app.example.com/auth/callback?${query}`;
 *
 * // POST /auth/exchange
 * const { userId, next } = await codes.redeem({ code: body.code, verifier: body.verifier });
 * ```
 * * * *
 * @typeParam Grant What a code is worth, e.g. the user's id and the page to return to
 */
export class SignInCodes<Grant> {
  static readonly #LIFETIME = minutes(1);
  /** Of `randomToken()` and of a SHA-256: 32 bytes as base64url */
  static readonly #TOKEN = /^[\w-]{43}$/;
  /** RFC 7636, section 4.1 */
  static readonly #VERIFIER = /^[\w.~-]{43,128}$/;

  readonly #store: SignInCodeStore<Grant>;
  readonly #lifetime: number;

  constructor({ store, lifetime = SignInCodes.#LIFETIME }: SignInCodesOptions<Grant>) {
    this.#store = store;
    this.#lifetime = lifetime;
  }

  /**
   * The challenge a sign-in starts with, checked. {@link SignInCodes.issue} takes only a checked one
   *
   * @param value What the login route received, e.g. its `challenge` query parameter
   * @throws BadRequestException when it is missing or not a base64url SHA-256
   */
  static challenge(value: unknown): SignInChallenge {
    return SignInCodes.#wellFormed('challenge', value, SignInCodes.#TOKEN) as SignInChallenge;
  }

  /**
   * Makes a code for a finished sign-in and stores its hash
   *
   * @param challenge The challenge the sign-in started with
   * @param grant What the code is worth
   * @returns The query parameters for the web app's address
   */
  async issue(challenge: SignInChallenge, grant: Grant): Promise<{ code: string; challenge: string }> {
    const code = randomToken();
    await this.#store.add({
      codeHash: sha256(code, 'hex'),
      challenge: SignInCodes.challenge(challenge),
      grant,
      expiresAt: new Date(Date.now() + this.#lifetime),
    });

    return { code, challenge };
  }

  /**
   * What a code is worth, once and only for the browser that began its sign-in. A wrong verifier spends the code too
   *
   * @param request What the web app posted
   * @throws BadRequestException when the code or the verifier is missing or malformed; this spends nothing
   * @throws UnauthorizedException when the code is unknown, used, expired or another browser's; the answer does not say
   *   which
   */
  async redeem(request: RedeemSignInCode): Promise<Grant> {
    const code = SignInCodes.#wellFormed('code', request.code, SignInCodes.#TOKEN);
    const verifier = SignInCodes.#wellFormed('verifier', request.verifier, SignInCodes.#VERIFIER);
    const stored = await this.#store.take(sha256(code, 'hex'));

    if (!stored || stored.expiresAt.getTime() <= Date.now() || !safeEqual(pkceChallenge(verifier), stored.challenge)) {
      throw new UnauthorizedException('The sign-in code is not valid, was already used or belongs to another browser');
    }

    return stored.grant;
  }

  /** The value when it is a string of the format. The error names the parameter, never the value */
  static #wellFormed(name: string, value: unknown, format: RegExp): string {
    if (typeof value !== 'string' || !format.test(value)) {
      throw new BadRequestException(`The sign-in ${name} is missing or malformed`);
    }

    return value;
  }
}
