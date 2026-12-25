import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import { defaultIfEmpty, firstValueFrom } from 'rxjs';

import { OidcProvider } from './oidc-provider';
import { OidcRelyingParty } from './oidc-relying-party';
import type { OidcEndpoints, OidcIdentity, OidcRelyingPartyOptions } from './oidc-relying-party-options';

/** An OpenID provider and the client whose ID tokens an {@link OidcIdTokenVerifier} accepts */
export interface OidcIdTokenVerifierOptions extends Pick<OidcRelyingPartyOptions, 'issuerUrl' | 'claims' | 'fetch' | 'logger'> {
  /** The client the tokens must be for (`aud`), e.g. the native app's client id at the provider */
  clientId: string;
  /** The JWKS URL, for a provider whose discovery document leaves it out or gets it wrong */
  endpoints?: Pick<OidcEndpoints, 'jwks'>;
}

/**
 * Uses up an ID token's nonce: answers `true` only when the nonce was given out for this sign-in and is used now for the
 * first time. Look it up and delete it in one atomic step, so that two requests with the same token can't both pass.
 */
export type OidcNonceUse = (nonce: string) => MaybeAsync<boolean>;

/**
 * Verifies ID tokens an app got from the provider itself, e.g. a native app (a public client with PKCE and no secret)
 * that signs in at the provider and sends the ID token to its API, which starts a session of its own. It makes the same
 * checks as {@link OidcRelyingParty}: signature against the provider's JWKS (RS256 / ES256 / PS256), `iss`, `aud`,
 * `exp`, `sub`, and the nonce, which the caller uses up. Access tokens marked as such (`typ: at+jwt`) are refused.
 *
 * Needs `jose` 6 and `rxjs` 7 (optional peer dependencies).
 *
 * ```typescript
 * import { OidcIdTokenVerifier } from '@telperion/node-utils/oidc';
 *
 * const verifier = new OidcIdTokenVerifier({
 *   issuerUrl: 'https://id.example.com',
 *   clientId: 'my-mobile-app',
 *   claims: { email: 'email', name: 'name', trustEmail: false },
 * });
 *
 * // `consume` deletes the nonce this API gave out before and answers whether there was one
 * const identity = await verifier.verify(body.idToken, nonce => nonces.consume(nonce));
 * ```
 */
export class OidcIdTokenVerifier {
  /** Thrown when a token can't be trusted or the provider can't be reached: the same class as {@link OidcRelyingParty.Failure} */
  static readonly Failure = OidcProvider.Failure;

  readonly #options: OidcIdTokenVerifierOptions;
  readonly #provider: OidcProvider;

  constructor(options: OidcIdTokenVerifierOptions) {
    this.#options = options;
    this.#provider = new OidcProvider({ ...options, required: [] });
  }

  /**
   * Verifies an ID token and answers the account it is about. The nonce is used up last, so a token that fails another
   * check costs no nonce.
   *
   * @param idToken The ID token the app sent
   * @param useNonce Uses up the token's nonce and answers whether it was valid; an error it throws is passed on as it is
   * @throws OidcIdTokenVerifier.Failure when the token can't be trusted or the provider can't be reached
   */
  async verify(idToken: string, useNonce: OidcNonceUse): Promise<OidcIdentity> {
    const { issuer, subject, claims } = await this.#provider.verifyIdToken(idToken, this.#options.clientId);
    const nonce = claims['nonce'];

    if (typeof nonce !== 'string' || !nonce) {
      throw new OidcIdTokenVerifier.Failure('ID token without nonce');
    }

    const used = await firstValueFrom(deferMaybeAsync(() => useNonce(nonce)).pipe(defaultIfEmpty(false)));

    if (used !== true) {
      throw new OidcIdTokenVerifier.Failure('Nonce unknown or already used');
    }

    return { issuer, subject, ...OidcRelyingParty.profileFromClaims(claims, this.#options.claims) };
  }
}
