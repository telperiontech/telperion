import type { InjectionToken, Type } from '@nestjs/common';
import type { JwtVerifyOptions } from '@nestjs/jwt';

import type { JwtAuthGuardRequest, JwtAuthGuardVerifier } from './jwt-auth-guard-options';

/**
 * Options of {@link createClaimBoundVerifier}
 */
export interface ClaimBoundVerifierOptions<Payload extends object, Request extends object = JwtAuthGuardRequest> {
  /**
   * The bound claim of a verified payload, e.g. `payload => payload.tenantId ?? null`
   */
  claim: (payload: Payload) => unknown;

  /**
   * The value the claim must have for this request, e.g. the tenant a middleware resolved from the host. Compared
   * with `Object.is`, so normalize both sides (e.g. `undefined` to `null`).
   */
  expected: (request: Request) => unknown;

  /**
   * The injection token of the {@link JwtAuthGuardVerifier} that checks the token itself (signature, expiry, …);
   * without it, the `JwtService` of `@nestjs/jwt`
   */
  verifier?: InjectionToken;

  /**
   * Options of `JwtService.verifyAsync`; only without a `verifier`
   */
  verifyOptions?: JwtVerifyOptions;

  /**
   * The message of the 401 for a token bound to another value. A `createJwtAuthGuard` answers its own
   * `unauthorizedMessage` instead, so this shows only where the verifier is called directly.
   *
   * @default 'The token was issued for another context'
   */
  message?: string;
}

/**
 * The verifier class {@link createClaimBoundVerifier} returns
 */
export type ClaimBoundVerifierType<Payload extends object, Request extends object = JwtAuthGuardRequest> = Type<JwtAuthGuardVerifier<Payload, Request>>;
