import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { applyDecorators, Controller, Get, HttpStatus, Inject, type InjectionToken, Logger, Req, Res } from '@nestjs/common';
import { PARAMTYPES_METADATA } from '@nestjs/common/constants';
import { describeError } from '@telperion/js-utils/error/describe-error';
import express, { type Request, type RequestHandler, type Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { SpaControllerOptions, SpaControllerType } from './spa-controller-options';

/**
 * #### Create SPA Controller
 *
 * Creates a controller that serves a single-page app's build (Angular, React, …) from the service's own origin, the
 * NestJS counterpart of go-kit's `spa`:
 *
 * - the app's pages (`paths`) answer with the build's `index.html`, never cached (`no-store`), with a strict
 *   `Content-Security-Policy` and `Referrer-Policy: no-referrer`; `transform` may change the HTML per request
 * - while the build has no `index.html`, the pages answer **503** (`unavailable`) and the error is logged
 * - `assets()` serves the build's content-hashed files, cached for a year as `immutable`
 *
 * `transform` and `unavailable` receive the `inject` providers, like a factory provider's `useFactory`. Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createSpaController } from '@telperion/nest-pack/spa';
 *
 * export const WebController = createSpaController({
 *   root: join(import.meta.dirname, 'public', 'web'),
 *   paths: ['sign-in', 'sign-up', 'consent'],
 *   inject: [ThemeService],
 *   transform: (html, request, theme: ThemeService) => html.replace('</head>', `${theme.style(request)}</head>`),
 * });
 *
 * @Module({ controllers: [WebController], providers: [ThemeService] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Accounts', description: '…', defaultPort: 3000, handlers: [WebController.assets()] });
 * ```
 * * * *
 * @param options Where the build is, which paths are pages, and the pages' headers
 * @returns A controller class with `assets()`
 */
export function createSpaController<const Tokens extends readonly InjectionToken[] = []>(options: SpaControllerOptions<Tokens>): SpaControllerType {
  const {
    root,
    paths,
    contentSecurityPolicy = createSpaController.CONTENT_SECURITY_POLICY,
    inject = [],
    transform = html => html,
    unavailable = () => createSpaController.UNAVAILABLE,
    decorators = [],
  } = options;

  @Controller()
  @applyDecorators(...decorators)
  class SpaController {
    static readonly headers: Readonly<Record<string, string>> = Object.freeze({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': contentSecurityPolicy,
      ...options.headers,
    });

    private static readonly logger = new Logger('SpaController');

    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    static assets(): RequestHandler {
      return express.static(root, {
        index: false,
        immutable: true,
        maxAge: '365d',
        ...options.assets,
        setHeaders: (response, path, stat) => {
          response.set(path.endsWith('.html') ? SpaController.headers : {});
          options.assets?.setHeaders?.(response, path, stat);
        },
      });
    }

    /** The build's `index.html` as `transform` makes it, or the `unavailable` page while there is none */
    @Get(paths as string | string[])
    async page(@Req() request: Request, @Res() response: Response): Promise<void> {
      const page = await readFile(join(root, 'index.html'), 'utf8').then(
        async html => ({ status: HttpStatus.OK, html: await transform(html, request, ...this.dependencies) }),
        async (error: unknown) => {
          SpaController.logger.error(`The app's build is missing in ${root}: ${describeError(error)}`);

          return { status: HttpStatus.SERVICE_UNAVAILABLE, html: await unavailable(request, ...this.dependencies) };
        },
      );

      response.status(page.status).set(SpaController.headers).type('html').send(page.html);
    }
  }

  // Nest takes the constructor's parameters from `design:paramtypes`. Compilers emit `[Object]` for the rest
  // parameter, which Nest cannot resolve when nothing is injected; one entry per injected provider instead
  Reflect.defineMetadata(PARAMTYPES_METADATA, inject.map(() => Object), SpaController);
  inject.forEach((token, index) => Inject(token)(SpaController, undefined, index));

  return SpaController;
}

/**
 * The default `Content-Security-Policy` of {@link createSpaController}'s pages: scripts, styles, fonts, images and
 * requests from this origin only (images also as `data:` URLs), inline styles allowed (Angular adds component styles
 * in `<style>` elements), never framed, forms post to this origin only, no plugins
 */
createSpaController.CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

/**
 * The default page of {@link createSpaController} while the build is missing
 */
createSpaController.UNAVAILABLE = '<!doctype html><title>Unavailable</title><p>This page is not available right now.</p>';
