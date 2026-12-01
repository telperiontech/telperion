import type { CanActivate, Type } from '@nestjs/common';
import type { JwtVerifyOptions } from '@nestjs/jwt';

/**
 * What a {@link createJwtAuthGuard} reads from a request
 */
export interface JwtAuthGuardRequest {
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Options of {@link createJwtAuthGuard}
 */
export interface JwtAuthGuardOptions<Request extends object = JwtAuthGuardRequest> {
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
   * Options of `JwtService.verifyAsync`, e.g. the `audience`, `issuer` or a `secret` other than the `JwtModule`'s
   */
  verifyOptions?: JwtVerifyOptions;

  /**
   * The request property the verified payload is written to
   *
   * @default 'user'
   */
  property?: string;
}

/**
 * The guard class {@link createJwtAuthGuard} returns, with its decorators
 */
export interface JwtAuthGuardType<Payload extends object> extends Type<CanActivate> {
  /**
   * Route or controller decorator: the route needs no token. A method's setting replaces its controller's.
   */
  public(): MethodDecorator & ClassDecorator;

  /**
   * Parameter decorator: the verified token payload, `undefined` on public routes
   */
  user(...pipes: unknown[]): ParameterDecorator;

  /**
   * The verified payload of a request, `undefined` before the guard ran or on public routes
   */
  userOf(request: object): Payload | undefined;
}
