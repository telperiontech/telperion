import type { InjectionToken } from '@nestjs/common';
import type { ModuleRef } from '@nestjs/core';
import type { JwtVerifyOptions } from '@nestjs/jwt';

import type { JwtAuthGuardVerifier } from './jwt-auth-guard-options';

/**
 * Where a guard or verifier gets its token verification from: a {@link JwtAuthGuardVerifier} injected under `verifier`,
 * or else the `JwtService` of `@nestjs/jwt`. Internal to `auth`.
 */
export class VerifierSource {
  /**
   * The verifier, resolved when first needed
   *
   * @param verifier The injection token of a verifier, `undefined` for the `JwtService`
   * @param source What was injected for `verifier ?? ModuleRef`: the verifier, or the `ModuleRef` to find the `JwtService` in
   * @param verifyOptions Options of `JwtService.verifyAsync`
   */
  static of<Payload extends object, Request extends object>(
    verifier: InjectionToken | undefined,
    source: JwtAuthGuardVerifier<Payload, Request> | ModuleRef,
    verifyOptions?: JwtVerifyOptions,
  ): () => Promise<JwtAuthGuardVerifier<Payload, Request>> {
    return verifier === undefined
      ? () => VerifierSource.jwtService(source as ModuleRef, verifyOptions)
      : () => Promise.resolve(source as JwtAuthGuardVerifier<Payload, Request>);
  }

  /**
   * Verifies with the `JwtService` of `@nestjs/jwt`, imported only here so apps with a `verifier` need not install it.
   * Looked up in the whole app, as the guard's module only imports `JwtModule`.
   */
  private static jwtService<Payload extends object, Request extends object>(
    moduleRef: ModuleRef,
    verifyOptions: JwtVerifyOptions | undefined,
  ): Promise<JwtAuthGuardVerifier<Payload, Request>> {
    return import('@nestjs/jwt')
      .then(({ JwtService }) => moduleRef.get(JwtService, { strict: false }))
      .then(jwt => ({ verify: token => jwt.verifyAsync<Payload>(token, verifyOptions) }));
  }
}
