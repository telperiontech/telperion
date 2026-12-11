import { createParamDecorator, type ExecutionContext, Injectable, type InjectionToken, type NestMiddleware, NotFoundException } from '@nestjs/common';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { HostResolverOptions, HostResolverRequest, HostResolverType } from './host-resolver-options';
import { injectDependencies } from '../internal/inject-dependencies';

/**
 * #### Create Host Resolver
 *
 * Creates a middleware that resolves every request's host to an entity before guards and routes run, e.g. the tenant
 * of `acme.example.com` in a multi-tenant app or the site of a custom domain:
 *
 * - `resolve` gives the entity: it is kept on the request, read with `@Resolver.resolved()` or `Resolver.of(request)`
 * - `resolve` gives `null`: a host served without an entity (e.g. the base domain), kept as `null`
 * - `resolve` gives `undefined`: **404** `notFound`, before any guard (sign-in included) runs
 *
 * `resolve` receives the `inject` providers, like a factory provider's `useFactory`. The host is Express'
 * `request.hostname` (so set `trust proxy` behind a proxy), or else the `Host` header without its port, in lower case.
 * Pair it with `subdomainOf` of `@telperion/js-utils/url` to read a tenant label from the host. HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createHostResolver } from '@telperion/nest-pack/host';
 *
 * export const TenantResolver = createHostResolver({
 *   inject: [TenantsService],
 *   // TenantsService.byHost: `null` for `example.com` itself, the tenant of `<slug>.example.com` (found with
 *   // `subdomainOf(host, 'example.com')`), `undefined` for any other host or an unknown slug
 *   resolve: (host, _request, tenants: TenantsService) => tenants.byHost(host),
 * });
 *
 * @Module({ providers: [TenantsService, TenantResolver] })
 * export class AppModule implements NestModule {
 *   configure(consumer: MiddlewareConsumer) {
 *     consumer.apply(TenantResolver).exclude('health').forRoutes('*path');
 *   }
 * }
 *
 * @Controller('settings')
 * export class SettingsController {
 *   @Get()
 *   settings(@TenantResolver.resolved() tenant: Tenant | null) {}
 * }
 * ```
 * * * *
 * @param options How to resolve a host, which providers that needs, and where the entity is kept
 * @returns An injectable middleware class with `of()` and `resolved()`
 */
export function createHostResolver<Entity, Request extends HostResolverRequest = HostResolverRequest, const Tokens extends readonly InjectionToken[] = []>(
  options: HostResolverOptions<Entity, Request, Tokens>,
): HostResolverType<Entity> {
  const { inject = [], resolve, property = Symbol('host-resolver:entity'), notFound = 'Not Found' } = options;

  @Injectable()
  class HostResolver implements NestMiddleware {
    static readonly resolved = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Entity | null | undefined => HostResolver.of(context.switchToHttp().getRequest<object>()),
    );

    /** The host part of a `Host` header: a bracketed IPv6 address or everything before the port */
    private static readonly HOST = /^(\[[^\]]*\]|[^:]*)/;

    /** Reads the host name of a request */
    private static readonly hostOf: (request: Request) => string = options.host ?? (request => HostResolver.defaultHost(request));

    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    static of(request: object): Entity | null | undefined {
      return (request as Partial<Record<string | symbol, Entity | null>>)[property];
    }

    /**
     * `request.hostname`, or else the `Host` header without its port; lower case, `''` when there is none
     */
    private static defaultHost({ hostname, headers }: HostResolverRequest): string {
      return (hostname ?? HostResolver.HOST.exec(String(headers['host'] ?? ''))?.[1] ?? '').toLowerCase();
    }

    private static notFound(): never {
      throw new NotFoundException(notFound);
    }

    use(request: Request, _response: unknown, next: (error?: unknown) => void): Promise<void> {
      return Promise.resolve(resolve(HostResolver.hostOf(request), request, ...this.dependencies))
        .then(entity => (entity === undefined ? HostResolver.notFound() : entity))
        .then(entity => (Object.assign(request, { [property]: entity }), next()));
    }
  }

  injectDependencies(HostResolver, inject);

  return HostResolver;
}
