import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';

import type { ClaimBoundVerifierOptions, ClaimBoundVerifierType } from './claim-bound-verifier-options';
import type { JwtAuthGuardRequest, JwtAuthGuardVerifier } from './jwt-auth-guard-options';
import { VerifierSource } from './verifier-source';

/**
 * #### Create Claim Bound Verifier
 *
 * Creates a {@link JwtAuthGuardVerifier} for `createJwtAuthGuard` that binds a claim of the token to a value taken from
 * the request: a token is accepted only when it verifies and its claim equals the request's value (`Object.is`),
 * otherwise the guard answers **401**. Use it to keep tokens where they were issued, e.g. a tenant's token on the
 * tenant's host, an organization's token on the organization's routes, or a device's token with the device's header.
 *
 * The token itself is verified with the `JwtService` of `@nestjs/jwt`, or with the verifier under `verifier`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createClaimBoundVerifier, createJwtAuthGuard } from '@telperion/nest-pack/auth';
 * import { TenantResolver } from './tenant-resolver';
 *
 * export const TenantTokenVerifier = createClaimBoundVerifier<TokenPayload>({
 *   claim: payload => payload.tenantId ?? null,
 *   expected: request => TenantResolver.of(request)?.id ?? null,
 * });
 *
 * export const AuthGuard = createJwtAuthGuard<TokenPayload>({ verifier: TenantTokenVerifier });
 *
 * @Module({
 *   imports: [JwtModule.register({ secret: process.env.JWT_SECRET })],
 *   providers: [TenantTokenVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
 * })
 * export class AppModule {}
 * ```
 * * * *
 * @param options The claim, the value it must have, and how the token is verified
 * @returns An injectable verifier class; provide it and pass it as `verifier` of `createJwtAuthGuard`
 * @throws When `verifyOptions` come with a `verifier`, as only the `JwtService` reads them
 */
export function createClaimBoundVerifier<Payload extends object, Request extends object = JwtAuthGuardRequest>(
  options: ClaimBoundVerifierOptions<Payload, Request>,
): ClaimBoundVerifierType<Payload, Request> {
  const { claim, expected, verifier, verifyOptions, message = 'The token was issued for another context' } = options;

  if (verifier !== undefined && verifyOptions !== undefined) {
    throw new Error('createClaimBoundVerifier: `verifyOptions` are options of the JwtService of @nestjs/jwt; pass them to the `verifier` instead');
  }

  @Injectable()
  class ClaimBoundVerifier implements JwtAuthGuardVerifier<Payload, Request> {
    /** The verifier of the token itself */
    private readonly base: () => Promise<JwtAuthGuardVerifier<Payload, Request>>;

    /**
     * @param source The `verifier`, or without one the `ModuleRef` the `JwtService` is resolved from
     */
    constructor(source: JwtAuthGuardVerifier<Payload, Request> | ModuleRef) {
      this.base = VerifierSource.of(verifier, source, verifyOptions);
    }

    private static refuse(): never {
      throw new UnauthorizedException(message);
    }

    verify(token: string, request: Request): Promise<Payload> {
      return this.base()
        .then(base => base.verify(token, request))
        .then(payload => [payload].find(verified => Object.is(claim(verified), expected(request))) ?? ClaimBoundVerifier.refuse());
    }
  }

  Inject(verifier ?? ModuleRef)(ClaimBoundVerifier, undefined, 0);

  return ClaimBoundVerifier;
}
