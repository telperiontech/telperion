import { safeEqual } from '@telperion/node-utils/crypto';

import type { RegistryClient, RegistrySignInOptions } from './registry-sign-in';

/**
 * Who a registry request signed in as: the publisher (with the publish token), or a reader the product knows
 */
export type RegistryPrincipal<Reader> = { kind: 'publisher' } | { kind: 'reader'; reader: Reader };

/**
 * The publisher of a registry: whoever has the one token that publishes, compared in constant time.
 *
 * Internal to this package: not exported.
 */
export class RegistryPublisher {
  /** The shortest token that is accepted */
  static readonly MIN_TOKEN_LENGTH = 32;

  readonly #token: string | undefined;

  /**
   * @param token The publish token; without one (`undefined` or `''`) nobody is the publisher
   */
  constructor(token: string | undefined) {
    this.#token = token || undefined;

    if ((this.#token?.length ?? Infinity) < RegistryPublisher.MIN_TOKEN_LENGTH) {
      throw new Error(`The registry's publish token must be a random value of at least ${RegistryPublisher.MIN_TOKEN_LENGTH} characters`);
    }
  }

  /**
   * @param readerOf Who a credential that is not the publish token belongs to
   * @returns Who any credential belongs to, for a `RegistrySignIn`
   */
  or<Reader>(readerOf: RegistrySignInOptions<Reader>['authenticate']): RegistrySignInOptions<RegistryPrincipal<Reader>>['authenticate'] {
    return async (credential: string, client: RegistryClient) => {
      if (this.#token !== undefined && safeEqual(credential, this.#token)) {
        return { kind: 'publisher' };
      }

      const reader = await readerOf(credential, client);

      return reader === null || reader === undefined ? undefined : { kind: 'reader', reader };
    };
  }
}
