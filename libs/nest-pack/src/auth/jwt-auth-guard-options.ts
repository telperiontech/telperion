import type { CanActivate, ExecutionContext, InjectionToken, Type } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { JwtVerifyOptions } from '@nestjs/jwt';

/**
 * What a {@link createJwtAuthGuard} reads from a request
 */
export interface JwtAuthGuardRequest {
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Verifies tokens for a {@link createJwtAuthGuard} in place of the `JwtService` of `@nestjs/jwt`,
 * e.g. with `jwtVerify` and a JWKS of `jose`. Provide it under the token given as `verifier`.
 */
export interface JwtAuthGuardVerifier<Payload extends object = object, Request extends object = JwtAuthGuardRequest> {
  /**
   * The payload of a valid token; throws (or rejects) for an invalid or expired one
   *
   * @param token The token `extract` read
   * @param request The HTTP request the token came with
   */
  verify(token: string, request: Request): Payload | Promise<Payload>;
}

/**
 * How a {@link createJwtAuthGuard} treats routes marked with `public()`:
 *
 * - `'skip'`: the token is not read, the route has no user
 * - `'optional'`: a valid token gives the route its user; a missing, invalid or expired token passes as anonymous
 */
export type JwtAuthGuardPublicRoutes = 'skip' | 'optional';

/**
 * The options of {@link createJwtAuthGuard} besides the verification
 */
export interface JwtAuthGuardBaseOptions<Request extends object = JwtAuthGuardRequest> {
  /**
   * The message of the 401 answer for an expired token, so clients can renew the token and retry
   * (e.g. `ApiAuth.expired` of `@telperion/ng-pack/http`)
   *
   * @default 'TokenExpired'
   */
  expiredMessage?: string;

  /**
   * The message of the 401 answer for a missing or invalid token
   *
   * @default 'Unauthorized'
   */
  unauthorizedMessage?: string;

  /**
   * Reads the token from a request
   *
   * @default the token of an `Authorization: Bearer <token>` header
   */
  extract?: (request: Request) => string | null | undefined;

  /**
   * Whether a verification error means an expired token, which answers `expiredMessage`
   *
   * @default recognizes the errors of jsonwebtoken (`@nestjs/jwt`, `name === 'TokenExpiredError'`) and jose (`code === 'ERR_JWT_EXPIRED'`)
   */
  isExpired?: (error: unknown) => boolean;

  /**
   * How routes marked with `public()` treat tokens, see {@link JwtAuthGuardPublicRoutes}
   *
   * @default 'skip'
   */
  publicRoutes?: JwtAuthGuardPublicRoutes;

  /**
   * The request property the verified payload is written to
   *
   * @default 'user'
   */
  property?: string;
}

/**
 * Verification with the `JwtService` of `@nestjs/jwt`
 */
export interface JwtAuthGuardJwtServiceOptions {
  verifier?: undefined;

  /**
   * Options of `JwtService.verifyAsync`, e.g. the `audience`, `issuer` or a `secret` other than the `JwtModule`'s
   */
  verifyOptions?: JwtVerifyOptions;
}

/**
 * Verification with a verifier of its own
 */
export interface JwtAuthGuardCustomVerifierOptions {
  /**
   * The injection token of a {@link JwtAuthGuardVerifier}, e.g. one verifying with a JWKS. With it, the guard does not use `@nestjs/jwt`.
   */
  verifier: InjectionToken;

  /**
   * Only for the `JwtService`; pass these options to the verifier itself
   */
  verifyOptions?: never;
}

/**
 * Options of {@link createJwtAuthGuard}: the `JwtService` of `@nestjs/jwt` verifies the tokens, or the `verifier`
 */
export type JwtAuthGuardOptions<Request extends object = JwtAuthGuardRequest> = JwtAuthGuardBaseOptions<Request> &
  (JwtAuthGuardJwtServiceOptions | JwtAuthGuardCustomVerifierOptions);

/**
 * The guard class {@link createJwtAuthGuard} returns, with its decorators
 */
export interface JwtAuthGuardType<Payload extends object> extends Type<CanActivate> {
  /**
   * Route or controller decorator: the route needs no token (see `publicRoutes` for reading one anyway).
   * A method's setting replaces its controller's.
   */
  public(): MethodDecorator & ClassDecorator;

  /**
   * Whether the route of a context is marked with `public()`, for other guards and interceptors that skip public
   * routes (throttling, auditing, resolving the user, …). A method's setting replaces its controller's.
   *
   * @param context The context of the route, e.g. of `canActivate` or `intercept`
   * @param reflector Reads the markers; a `Reflector` of its own by default
   */
  isPublic(context: ExecutionContext, reflector?: Reflector): boolean;

  /**
   * Parameter decorator: the verified token payload; on public routes `undefined`, or with `publicRoutes: 'optional'`
   * the payload of a valid token
   */
  user(...pipes: unknown[]): ParameterDecorator;

  /**
   * The verified payload of a request, `undefined` before the guard ran or on public routes without a valid token
   */
  userOf(request: object): Payload | undefined;
}
