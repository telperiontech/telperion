import type { CanActivate, InjectionToken, Type } from '@nestjs/common';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { SignInGuardRefusal } from './sign-in-guard-options';

/**
 * The parts of an HTTP request an API key guard reads itself: the headers (for `Authorization`)
 */
export interface ApiKeyGuardRequest {
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Options of {@link createApiKeyGuard}
 */
export interface ApiKeyGuardOptions<Entity, Request extends ApiKeyGuardRequest = ApiKeyGuardRequest, Tokens extends readonly InjectionToken[] = []> {
  /**
   * Providers handed to `find` and `touch`, e.g. `[ApiKeysService]`
   *
   * @default []
   */
  inject?: Tokens;

  /**
   * Finds what a key belongs to by the key's hash, e.g. the API key row with its tenant; `null` or `undefined` for an
   * unknown or revoked key, which answers 401. Look the hash up with a unique index: the key itself is never stored.
   *
   * @param hash The presented key's hash, see `hash`
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` providers
   */
  find: (hash: string, request: Request, ...dependencies: InjectedDependencies<Tokens>) => Entity | null | undefined | Promise<Entity | null | undefined>;

  /**
   * The form of the app's keys, e.g. `/^pdk_[a-z0-9-]+_[A-Za-z0-9_-]{43}$/`: a key of another form is refused
   * without calling `find`. No `g` or `y` flag.
   *
   * @default any key
   */
  format?: RegExp;

  /**
   * How a key becomes the hash `find` looks up, the same way the app stored it
   *
   * @default SHA-256 in hex, `sha256(key, 'hex')` of `@telperion/node-utils/crypto`
   */
  hash?: (key: string) => string;

  /**
   * Runs after a key passed, e.g. to set its last use. The request does not wait for it; a failure is logged.
   *
   * @param entity What `find` gave
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` providers
   */
  touch?: (entity: Entity, request: Request, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The answer without a key, or with one of another form, unknown or revoked: **401**
   *
   * @default 'Unauthorized'
   */
  unauthorized?: SignInGuardRefusal<Request>;
}

/**
 * The guard class {@link createApiKeyGuard} returns
 */
export interface ApiKeyGuardType<Entity> extends Type<CanActivate> {
  /**
   * Parameter decorator: what the key the guard let through belongs to. Throws when the route does not use the guard.
   */
  entity(...pipes: unknown[]): ParameterDecorator;

  /**
   * What the key belongs to for a request, or `undefined` before the guard ran or when it refused the request
   */
  entityOf(request: object): Entity | undefined;
}
