import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';

import type { JwtAuthGuardOptions, JwtAuthGuardRequest, JwtAuthGuardType } from './jwt-auth-guard-options';

/**
 * #### Create JWT Auth Guard
 *
 * Creates a guard that requires a valid JWT on every route, for use as the global `APP_GUARD`:
 *
 * - routes and controllers marked with `@Guard.public()` pass without a token
 * - a missing, malformed or invalid token (bad signature, wrong audience, …): **401** `unauthorizedMessage`
 * - an expired token: **401** `expiredMessage` (`'TokenExpired'`), so clients can tell "renew and retry" from "sign in"
 * - otherwise the payload is written to `request.user` (see `property`) and is available through `@Guard.user()`
 *
 * Tokens are verified with the `JwtService` of `@nestjs/jwt`: register `JwtModule` (with the secret or keys) in
 * the module that provides the guard. The token comes from the `Authorization: Bearer` header unless `extract`
 * reads it from elsewhere. HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
 * import { APP_GUARD } from '@nestjs/core';
 * import { JwtModule } from '@nestjs/jwt';
 *
 * export const AuthGuard = createJwtAuthGuard<TokenPayload>();
 *
 * @Module({
 *   imports: [JwtModule.register({ secret: process.env.JWT_SECRET })],
 *   providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
 * })
 * export class AppModule {}
 *
 * @Controller('huddles')
 * export class HuddlesController {
 *   @Get()
 *   list(@AuthGuard.user() user: TokenPayload) {}
 *
 *   @Get('health')
 *   @AuthGuard.public()
 *   health() {}
 * }
 * ```
 *
 * To give the guard a class name of its own, extend it: `@Injectable() export class AuthGuard extends createJwtAuthGuard<TokenPayload>() {}`.
 *
 * Other guards and interceptors can skip public routes with `AuthGuard.isPublic(context)`.
 * * * *
 * @param options Messages, where the token comes from, verification options and where the payload goes
 * @returns An injectable guard class with `public()`, `isPublic()`, `user()` and `userOf()`
 */
export function createJwtAuthGuard<Payload extends object, Request extends object = JwtAuthGuardRequest>(
  options: JwtAuthGuardOptions<Request> = {},
): JwtAuthGuardType<Payload> {
  const {
    expiredMessage = 'TokenExpired',
    unauthorizedMessage = 'Unauthorized',
    extract,
    verifyOptions,
    property = 'user',
  } = options;
  const publicKey = Symbol('jwt-auth-guard:public');

  @Injectable()
  class JwtAuthGuard implements CanActivate {
    static readonly user = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Payload | undefined => JwtAuthGuard.userOf(context.switchToHttp().getRequest<object>()),
    );

    /**
     * @param reflector Reads `public()` markers
     * @param jwt Verifies tokens
     */
    constructor(
      private readonly reflector: Reflector,
      private readonly jwt: JwtService,
    ) {}

    /** Reads `public()` markers when `isPublic()` gets no reflector; `Reflector` needs no dependencies */
    private static readonly defaultReflector = new Reflector();

    static public(): MethodDecorator & ClassDecorator {
      return SetMetadata(publicKey, true);
    }

    static isPublic(context: ExecutionContext, reflector: Reflector = JwtAuthGuard.defaultReflector): boolean {
      return !!reflector.getAllAndOverride<boolean | undefined>(publicKey, [context.getHandler(), context.getClass()]);
    }

    static userOf(request: object): Payload | undefined {
      return (request as Partial<Record<string, Payload>>)[property];
    }

    /**
     * The token of an `Authorization: Bearer <token>` header (the scheme is case-insensitive)
     */
    private static bearerToken({ headers }: JwtAuthGuardRequest): string | undefined {
      const header = headers['authorization'];

      return (typeof header === 'string' ? /^Bearer +(\S+)$/i.exec(header) : null)?.[1];
    }

    canActivate(context: ExecutionContext): boolean | Promise<boolean> {
      if (JwtAuthGuard.isPublic(context, this.reflector)) {
        return true;
      }

      const request = context.switchToHttp().getRequest<Request>();
      const token = extract ? extract(request) : JwtAuthGuard.bearerToken(request as unknown as JwtAuthGuardRequest);

      return token
        ? this.jwt.verifyAsync<Payload>(token, verifyOptions).then(
            payload => (Object.assign(request, { [property]: payload }), true),
            (error: unknown) => Promise.reject(new UnauthorizedException(error instanceof TokenExpiredError ? expiredMessage : unauthorizedMessage)),
          )
        : Promise.reject(new UnauthorizedException(unauthorizedMessage));
    }
  }

  [Reflector, JwtService].forEach((token, index) => Inject(token)(JwtAuthGuard, undefined, index));

  return JwtAuthGuard;
}

