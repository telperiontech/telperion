import { type CanActivate, type ExecutionContext, Inject, Injectable, NotFoundException, type Type, UnauthorizedException } from '@nestjs/common';
// The subpath, not the `crypto` barrel: that one brings the password hashers (argon2, bcryptjs) into every
// bundle of `@telperion/nest-pack/auth`, e.g. a Nest app in a Service Worker
import { safeEqual } from '@telperion/node-utils/crypto/safe-equal';

import { PARAMTYPES_METADATA } from '@nestjs/common/constants';
import type { BearerTokenGuardOptions } from './bearer-token-guard-options';

/**
 * #### Create Bearer Token Guard
 *
 * Creates a guard that lets a request through when its `Authorization: Bearer <token>` header carries one fixed
 * token, e.g. for a Prometheus `/metrics` endpoint or an internal webhook. The token is compared with `safeEqual`
 * of `@telperion/node-utils/crypto`, in constant time and without revealing its length; the scheme is
 * case-insensitive.
 *
 * - no or a wrong token: **401** `unauthorizedMessage`
 * - no token configured: **404** (the route does not exist), or **401** with `whenUnset: 'unauthorized'`
 *
 * The token is read once, when Nest creates the guard, from the providers in `inject`. HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createBearerTokenGuard } from '@telperion/nest-pack/auth';
 * import { CONTENT_TYPE } from '@telperion/node-utils/promtext';
 * import { ConfigService } from '@nestjs/config';
 *
 * export const MetricsTokenGuard = createBearerTokenGuard({
 *   inject: [ConfigService],
 *   token: (config: ConfigService) => config.get<string>('METRICS_TOKEN'),
 * });
 *
 * @Controller('metrics')
 * @UseGuards(MetricsTokenGuard)
 * export class MetricsController {
 *   @Get()
 *   @Header('Content-Type', CONTENT_TYPE)
 *   metrics(): string {}
 * }
 * ```
 * * * *
 * @param options Where the token comes from and how the guard answers without one
 * @returns An injectable guard class
 */
export function createBearerTokenGuard<Deps extends unknown[] = unknown[]>(options: BearerTokenGuardOptions<Deps>): Type<CanActivate> {
  const { token, inject = [], whenUnset = 'not-found', unauthorizedMessage = 'Unauthorized' } = options;

  @Injectable()
  class BearerTokenGuard implements CanActivate {
    /** The configured token; undefined closes the route */
    private readonly expected: string | undefined;

    constructor(...deps: unknown[]) {
      this.expected = token(...(deps as Deps)) || undefined;
    }

    /**
     * The token of an `Authorization: Bearer <token>` header (the scheme is case-insensitive)
     */
    private static bearerToken({ headers }: { headers: Record<string, string | string[] | undefined> }): string | undefined {
      const header = headers['authorization'];

      return (typeof header === 'string' ? /^Bearer +(\S+)$/i.exec(header) : null)?.[1];
    }

    canActivate(context: ExecutionContext): boolean {
      const presented = BearerTokenGuard.bearerToken(context.switchToHttp().getRequest());

      if (this.expected === undefined) {
        throw whenUnset === 'not-found' ? new NotFoundException() : new UnauthorizedException(unauthorizedMessage);
      }

      if (presented === undefined || !safeEqual(presented, this.expected)) throw new UnauthorizedException(unauthorizedMessage);

      return true;
    }
  }

  // Nest takes the constructor's parameters from `design:paramtypes`. Compilers emit `[Object]` for the rest
  // parameter, which Nest cannot resolve when nothing is injected; one entry per injected provider instead
  Reflect.defineMetadata(PARAMTYPES_METADATA, inject.map(() => Object), BearerTokenGuard);
  inject.forEach((dependency, index) => Inject(dependency)(BearerTokenGuard, undefined, index));

  return BearerTokenGuard;
}
