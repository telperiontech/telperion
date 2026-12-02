import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';

import type { JwtAuthGuardOptions, JwtAuthGuardRequest, JwtAuthGuardType, JwtAuthGuardVerifier } from './jwt-auth-guard-options';

/**
 * #### Create JWT Auth Guard
 *
 * Creates a guard that requires a valid JWT on every route, for use as the global `APP_GUARD`:
 *
 * - routes and controllers marked with `@Guard.public()` pass without a token; with `publicRoutes: 'optional'` a valid
 *   token still gives them the user, and a missing, invalid or expired one passes as anonymous
 * - a missing, malformed or invalid token (bad signature, wrong audience, …): **401** `unauthorizedMessage`
 * - an expired token (see `isExpired`): **401** `expiredMessage` (`'TokenExpired'`), so clients can tell "renew and retry" from "sign in"
 * - otherwise the payload is written to `request.user` (see `property`) and is available through `@Guard.user()`
 *
 * Tokens are verified with the `JwtService` of `@nestjs/jwt`: register `JwtModule` (with the secret or keys) in
 * the app. To verify otherwise (e.g. with a JWKS and `jose`), provide a {@link JwtAuthGuardVerifier} and pass its
 * injection token as `verifier`; then `@nestjs/jwt` is not needed. The token comes from the `Authorization: Bearer`
 * header unless `extract` reads it from elsewhere. HTTP only.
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
 * @param options Messages, where the token comes from, how it is verified, public routes and where the payload goes
 * @returns An injectable guard class with `public()`, `isPublic()`, `user()` and `userOf()`
 * @throws When `verifyOptions` come with a `verifier`, as only the `JwtService` reads them
 */
export function createJwtAuthGuard<Payload extends object, Request extends object = JwtAuthGuardRequest>(
  options: JwtAuthGuardOptions<Request> = {},
): JwtAuthGuardType<Payload> {
  const {
    expiredMessage = 'TokenExpired',
    unauthorizedMessage = 'Unauthorized',
    extract,
    verifier,
    verifyOptions,
    publicRoutes = 'skip',
    property = 'user',
  } = options;
  const publicKey = Symbol('jwt-auth-guard:public');

  if (verifier !== undefined && verifyOptions !== undefined) {
    throw new Error('createJwtAuthGuard: `verifyOptions` are options of the JwtService of @nestjs/jwt; pass them to the `verifier` instead');
  }

  @Injectable()
  class JwtAuthGuard implements CanActivate {
    static readonly user = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Payload | undefined => JwtAuthGuard.userOf(context.switchToHttp().getRequest<object>()),
    );

    /** Reads `public()` markers when `isPublic()` gets no reflector; `Reflector` needs no dependencies */
    private static readonly defaultReflector = new Reflector();

    /** Whether a verification error means an expired token: jsonwebtoken's `TokenExpiredError` or jose's `JWTExpired` */
    private static readonly isExpired =
      options.isExpired ??
      ((error: unknown): boolean =>
        typeof error === 'object' &&
        error !== null &&
        ((error as { name?: unknown }).name === 'TokenExpiredError' || (error as { code?: unknown }).code === 'ERR_JWT_EXPIRED'));

    /** The verifier of the requests */
    private readonly verifier: () => Promise<JwtAuthGuardVerifier<Payload, Request>>;

    /**
     * @param reflector Reads `public()` markers
     * @param source The `verifier`, or without one the `ModuleRef` the `JwtService` is resolved from
     */
    constructor(
      private readonly reflector: Reflector,
      source: JwtAuthGuardVerifier<Payload, Request> | ModuleRef,
    ) {
      this.verifier =
        verifier === undefined
          ? () => JwtAuthGuard.jwtServiceVerifier(source as ModuleRef)
          : () => Promise.resolve(source as JwtAuthGuardVerifier<Payload, Request>);
    }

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

    /**
     * Verifies with the `JwtService` of `@nestjs/jwt`, imported only here so apps with a `verifier` need not install it.
     * Looked up in the whole app, as the guard's module only imports `JwtModule`.
     */
    private static jwtServiceVerifier(moduleRef: ModuleRef): Promise<JwtAuthGuardVerifier<Payload, Request>> {
      return import('@nestjs/jwt')
        .then(({ JwtService }) => moduleRef.get(JwtService, { strict: false }))
        .then(jwt => ({ verify: token => jwt.verifyAsync<Payload>(token, verifyOptions) }));
    }

    canActivate(context: ExecutionContext): boolean | Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();
      const optional = JwtAuthGuard.isPublic(context, this.reflector);
      const token =
        optional && publicRoutes === 'skip'
          ? undefined
          : extract
            ? extract(request)
            : JwtAuthGuard.bearerToken(request as unknown as JwtAuthGuardRequest);

      return token
        ? this.verifier().then(verifier =>
            Promise.resolve(token)
              .then(value => verifier.verify(value, request))
              .then(
                payload => (Object.assign(request, { [property]: payload }), true),
                (error: unknown) =>
                  optional || Promise.reject(new UnauthorizedException(JwtAuthGuard.isExpired(error) ? expiredMessage : unauthorizedMessage)),
              ),
          )
        : optional || Promise.reject(new UnauthorizedException(unauthorizedMessage));
    }
  }

  [Reflector, verifier ?? ModuleRef].forEach((token, index) => Inject(token)(JwtAuthGuard, undefined, index));

  return JwtAuthGuard;
}
