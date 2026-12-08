import type { InjectionToken, NestMiddleware, Type } from '@nestjs/common';

import type { InjectedDependencies } from '../access/access-guard-options';

/**
 * What a {@link createHostResolver} reads from a request: Express' `hostname` (which honors `trust proxy`), or else
 * the `Host` header (e.g. the raw request Fastify hands to middleware)
 */
export interface HostResolverRequest {
  hostname?: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Options of {@link createHostResolver}
 */
export interface HostResolverOptions<Entity, Request extends HostResolverRequest, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers `resolve` receives after the request, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The entity a host stands for, e.g. the tenant of `acme.example.com`:
   * - an entity: kept on the request
   * - `null`: a host the app serves without an entity (e.g. the base domain of a multi-tenant app), kept as `null`
   * - `undefined`: a host the app does not serve, or an entity that does not exist: **404** `notFound`
   *
   * Errors it throws (or rejects with) answer as they are, e.g. an `HttpException` of your own.
   *
   * @param host The request's host name, lower case and without a port (see `host`)
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` tokens
   */
  resolve: (host: string, request: Request, ...dependencies: InjectedDependencies<Tokens>) => Entity | null | undefined | Promise<Entity | null | undefined>;

  /**
   * Reads the host name from a request
   *
   * @default `request.hostname`, or else the `Host` header without its port; lower case, `''` when there is none
   */
  host?: (request: Request) => string;

  /**
   * The request property the entity is kept in; set it to read the entity without the resolver class, e.g. `'tenant'`
   *
   * @default a symbol of its own
   */
  property?: string | symbol;

  /**
   * Message of the 404 answer for a host `resolve` gives `undefined` for
   *
   * @default 'Not Found'
   */
  notFound?: string;
}

/**
 * The middleware class {@link createHostResolver} returns, with its readers
 */
export interface HostResolverType<Entity> extends Type<NestMiddleware> {
  /**
   * The entity of a request: `null` for a host without one, `undefined` before the middleware ran (or on routes it
   * does not apply to)
   */
  of(request: object): Entity | null | undefined;

  /**
   * Parameter decorator: the entity of the request (see `of()`)
   */
  resolved(...pipes: unknown[]): ParameterDecorator;
}
