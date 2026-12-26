import type { Request } from 'express';

import { AuthLockout, type AuthLockoutOptions } from './auth-lockout';
import { RegistryCredential } from './registry-credential';

/**
 * The client of a registry request
 */
export interface RegistryClient {
  /** Its IP, as Express reads it (so set `trust proxy` behind a proxy) */
  ip: string;

  /** Its `User-Agent`, if any */
  userAgent: string | undefined;
}

/**
 * What a {@link RegistrySignIn} needs from its registry
 */
export interface RegistrySignInOptions<Principal> {
  /** Failed attempts allowed per IP */
  lockout: AuthLockoutOptions;

  /** Who a credential belongs to; `null` or `undefined` for nobody */
  authenticate: (credential: string, client: RegistryClient) => Principal | null | undefined | Promise<Principal | null | undefined>;

  /** The refusals, in the error format of the registry's protocol */
  refusals: {
    /** The IP is locked out for so many seconds */
    locked: (retryAfter: number) => Error;
    /** The request has no credential */
    missing: () => Error;
    /** The credential belongs to nobody */
    invalid: () => Error;
  };
}

/**
 * Signs a registry's clients in with the credential of each request, and counts the failed ones per IP.
 *
 * Internal to this package: not exported.
 */
export class RegistrySignIn<Principal> {
  readonly #lockout: AuthLockout;

  /**
   * @param options Who a credential belongs to, and the refusals
   */
  constructor(private readonly options: RegistrySignInOptions<Principal>) {
    this.#lockout = new AuthLockout(options.lockout);
  }

  /**
   * @param request The request
   * @returns Its IP and user agent
   */
  static clientOf(request: Request): RegistryClient {
    return { ip: request.ip ?? request.socket.remoteAddress ?? '', userAgent: request.get('user-agent') };
  }

  /**
   * @param request The request
   * @returns Who signed in; rejects with the refusal otherwise
   */
  async authenticate(request: Request): Promise<Principal> {
    const { authenticate, refusals } = this.options;
    const client = RegistrySignIn.clientOf(request);
    const credential = RegistryCredential.of(request.get('authorization'));
    const retryAfter = this.#lockout.retryAfter(client.ip);

    if (retryAfter !== undefined) {
      throw refusals.locked(retryAfter);
    }

    if (!credential) {
      throw refusals.missing();
    }

    const principal = await authenticate(credential, client);

    if (principal === null || principal === undefined) {
      this.#lockout.fail(client.ip);

      throw refusals.invalid();
    }

    return principal;
  }
}
