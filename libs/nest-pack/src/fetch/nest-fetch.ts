import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { FetchHttpAdapter } from './fetch-http-adapter';
import type { NestFetchApp, NestFetchOptions } from './nest-fetch-options';

/** A root module, as `NestFactory.create` takes it */
export type NestFetchModule = Parameters<typeof NestFactory.create>[0];

/**
 * #### Nest Fetch
 *
 * Starts a Nest app on a fetch runtime (Service Worker, Cloudflare Worker, Deno, Bun): `NestFactory.create` on a
 * {@link FetchHttpAdapter}, the optional global prefix, then `init()`. There is no `listen()`; pass the runtime's
 * requests to `handle`.
 *
 * Options default to what a fetch runtime needs: `logger: console` (Nest's `ConsoleLogger` writes to
 * `process.stdout`) and `abortOnError: false` (instead of `process.abort()` on a start-up error, the returned
 * promise rejects).
 *
 * In a browser, Nest's imports of Node built-ins must be bundled with stand-ins: see `FetchBundling` of
 * `@telperion/nest-pack/fetch/node`.
 *
 * * * *
 * Example, a Service Worker:
 * ```typescript
 * import 'reflect-metadata';
 * import { NestFetch } from '@telperion/nest-pack/fetch';
 *
 * const nest = NestFetch.create(AppModule, { globalPrefix: new URL('api', self.registration.scope).pathname });
 *
 * self.addEventListener('fetch', event => event.respondWith(nest.then(({ handle }) => handle(event.request))));
 * ```
 */
export class NestFetch {
  /** Options a fetch runtime needs, unless given */
  private static readonly defaults: NestApplicationOptions = { logger: console, abortOnError: false };

  /**
   * Creates and initializes the app
   *
   * @param module The app's root module
   * @param options The app's options and global prefix
   * @returns The app and its fetch handler
   */
  static create(module: NestFetchModule, { globalPrefix = '', ...options }: NestFetchOptions = {}): Promise<NestFetchApp> {
    const adapter = new FetchHttpAdapter();

    return NestFactory.create(module, adapter, { ...NestFetch.defaults, ...options })
      .then(app => app.setGlobalPrefix(globalPrefix).init())
      .then(app => ({ app, handle: request => adapter.handle(request) }));
  }
}
