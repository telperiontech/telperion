import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable, type InjectionToken, Logger, UnauthorizedException } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
// The subpath, not the `crypto` barrel: that one brings the password hashers (argon2, bcryptjs) into every
// bundle of `@telperion/nest-pack/auth`, e.g. a Nest app in a Service Worker
import { sha256 } from '@telperion/node-utils/crypto/sha256';

import type { InjectedDependencies } from '../access/access-guard-options';
import { bearerToken } from '../internal/bearer-token';
import { injectDependencies } from '../internal/inject-dependencies';
import { refusal } from '../internal/refusal';
import type { ApiKeyGuardOptions, ApiKeyGuardRequest, ApiKeyGuardType } from './api-key-guard-options';

/**
 * #### Create API Key Guard
 *
 * Creates a guard for machine clients that send one of many API keys as `Authorization: Bearer <key>`, e.g. the keys
 * a tenant makes for its products. The app stores only each key's hash (SHA-256 by default); the guard hashes the
 * presented key and `find` looks the hash up:
 *
 * - no key, a key that doesn't match `format`, or one `find` doesn't know: **401** `unauthorized`
 * - otherwise the request passes, and what the key belongs to is kept on the request for `@Guard.entity()`;
 *   `touch` then runs without delaying the request, e.g. to set the key's last use
 *
 * Unlike {@link createBearerTokenGuard} (one fixed token), the keys live in the database. They are found by their
 * hash through a unique index, so the lookup reveals nothing through its timing: guessing a hash needs the key.
 *
 * `find` and `touch` receive the `inject` providers. HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createApiKeyGuard } from '@telperion/nest-pack/auth';
 * import { IsNull } from 'typeorm';
 *
 * export const ProductKeyGuard = createApiKeyGuard({
 *   inject: [getRepositoryToken(TenantApiKey)],
 *   format: /^pdk_[a-z0-9-]+_[A-Za-z0-9_-]{43}$/,
 *   find: (hash, _request, keys: Repository<TenantApiKey>) => keys.findOneBy({ hash, revokedAt: IsNull() }),
 *   touch: (key, _request, keys: Repository<TenantApiKey>) => keys.update(key.id, { lastUsedAt: new Date() }),
 *   unauthorized: () => new HttpException({ code: 'invalid_api_key' }, HttpStatus.UNAUTHORIZED),
 * });
 *
 * @Controller('v1/subscriptions')
 * @UseGuards(ProductKeyGuard)
 * export class SubscriptionsController {
 *   @Get()
 *   list(@ProductKeyGuard.entity() key: TenantApiKey) {}
 * }
 * ```
 * * * *
 * @param options How to find a key's owner, the keys' form and hash, and the refusal
 * @returns An injectable guard class with `entity()` and `entityOf()`
 */
export function createApiKeyGuard<Entity, Request extends ApiKeyGuardRequest = ApiKeyGuardRequest, const Tokens extends readonly InjectionToken[] = []>(
  options: ApiKeyGuardOptions<Entity, Request, Tokens>,
): ApiKeyGuardType<Entity> {
  const { inject = [] as unknown as Tokens, find, format = /^/, hash = (key: string) => sha256(key, 'hex'), touch = () => undefined, unauthorized = 'Unauthorized' } = options;
  const entityKey = Symbol('api-key-guard:entity');

  @Injectable()
  class ApiKeyGuard implements CanActivate {
    static readonly entity = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Entity => ApiKeyGuard.entityOf(context.switchToHttp().getRequest<object>()) ?? ApiKeyGuard.notGuarded(),
    );

    private static readonly logger = new Logger('ApiKeyGuard');

    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    static entityOf(request: object): Entity | undefined {
      return (request as Partial<Record<symbol, Entity>>)[entityKey];
    }

    private static notGuarded(): never {
      throw new Error('The entity of an API key guard is read on a route without the guard; add `@UseGuards()` with it to the route or controller');
    }

    /** The presented key when it has the app's form; `undefined` otherwise */
    private static keyOf(request: Request): string | undefined {
      return [bearerToken(request)].find(key => key !== undefined && format.test(key));
    }

    canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();
      const key = ApiKeyGuard.keyOf(request);

      return Promise.resolve(key === undefined ? null : find(hash(key), request, ...this.dependencies)).then(entity => {
        if (entity === null || entity === undefined) throw refusal<Request>(unauthorized, UnauthorizedException)(request);

        Object.assign(request, { [entityKey]: entity });
        Promise.resolve()
          .then(() => touch(entity, request, ...this.dependencies))
          .catch((error: unknown) => ApiKeyGuard.logger.warn(`touch failed: ${describeError(error)}`));

        return true;
      });
    }
  }

  injectDependencies(ApiKeyGuard, inject);

  return ApiKeyGuard;
}
