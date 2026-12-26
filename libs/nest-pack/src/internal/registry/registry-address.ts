import type { Request } from 'express';

/**
 * The base URL of a registry that runs next to an API in one service, and which requests are the registry's.
 *
 * Internal to this package: not exported.
 */
export class RegistryAddress {
  /** The base URL, ending with `/` */
  readonly baseUrl: string;
  /** The base URL's path, starting and ending with `/` */
  readonly pathPrefix: string;
  readonly #host: string;

  /**
   * @param url The URL clients are given, e.g. `https://npm.example.com/`
   */
  constructor(url: string) {
    const { hostname, origin, pathname } = new URL(url);

    this.pathPrefix = pathname.replace(/\/*$/, '/');
    this.baseUrl = `${origin}${this.pathPrefix}`;
    this.#host = hostname.toLowerCase();
  }

  /**
   * @param request A request of the service
   * @returns The path relative to the base URL, or `undefined` for a request that is not the registry's
   */
  pathOf(request: Request): string | undefined {
    const ours = (request.hostname ?? '').toLowerCase() === this.#host && request.path.startsWith(this.pathPrefix);

    return ours ? request.path.slice(this.pathPrefix.length) : undefined;
  }
}
