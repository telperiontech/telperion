import type { InjectionToken, Type } from '@nestjs/common';
import type express from 'express';
import type { Request, RequestHandler } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';

/**
 * Options of {@link createSpaController}
 */
export interface SpaControllerOptions<Tokens extends readonly InjectionToken[]> {
  /**
   * The folder of the app's build: its `index.html` and its scripts, styles, fonts and images
   */
  root: string;

  /**
   * The app's pages: the routes that answer with its `index.html`, as `@Get()` takes them, e.g.
   * `['sign-in', 'sign-up', 'consent']`. `'{*path}'` makes every path a page; then mount it after the API's
   * controllers, and know that a missing asset answers with the page too.
   */
  paths: string | readonly string[];

  /**
   * The `Content-Security-Policy` of the pages and of `.html` assets
   *
   * @default {@link createSpaController.CONTENT_SECURITY_POLICY}: scripts, styles, fonts, images and requests from
   * this origin only, inline styles allowed (Angular adds component styles in `<style>` elements), never framed,
   * forms post to this origin only
   */
  contentSecurityPolicy?: string;

  /**
   * More headers of the pages and of `.html` assets, or other values of the default ones
   * (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`, the `contentSecurityPolicy`)
   */
  headers?: Readonly<Record<string, string>>;

  /**
   * Providers `transform` and `unavailable` receive after the request, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * Changes `index.html` for one request before it is sent, e.g. adds a `<style>` with a tenant's colours before
   * `</head>`. It runs on every request: `index.html` is read on each, so a new build needs no restart.
   *
   * @param html The build's `index.html`
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` tokens
   * @default the page as it is
   */
  transform?: (html: string, request: Request, ...dependencies: InjectedDependencies<Tokens>) => string | Promise<string>;

  /**
   * The HTML of the **503** page answered while the build has no `index.html` (the error is logged)
   *
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` tokens
   * @default a short plain page
   */
  unavailable?: (request: Request, ...dependencies: InjectedDependencies<Tokens>) => string | Promise<string>;

  /**
   * More decorators of the controller class, e.g. `ApiExcludeController()` of `@nestjs/swagger` to keep the pages
   * out of the API documents
   */
  decorators?: readonly ClassDecorator[];

  /**
   * Whether a file's name changes with its content, so browsers may keep it: these files get the caching of `assets`
   * (`immutable` for a year), all others `Cache-Control: no-cache`, i.e. they are revalidated on each use.
   * `() => true` gives every file the caching of `assets`.
   *
   * ```typescript
   * isHashed: file => createSpaController.isHashed(file) || file.startsWith('fonts/v2/'),
   * ```
   *
   * @param file The file's path in `root`, with `/` between folders, e.g. `media/inter-GST6CRB7.woff2`
   * @default {@link createSpaController.isHashed}: the names Angular, esbuild, Vite, Rollup and webpack give
   */
  isHashed?: (file: string) => boolean;

  /**
   * Options of `express.static` for the assets, over the defaults (`index: false`, `immutable`, `maxAge: '365d'`).
   * `immutable` and `maxAge` apply to the files `isHashed` recognises; `setHeaders` runs last, for every file, so it
   * can change any header.
   */
  assets?: SpaAssetOptions;
}

/**
 * Options of `express.static`, for the assets of {@link createSpaController}
 */
export type SpaAssetOptions = NonNullable<Parameters<typeof express.static>[1]>;

/**
 * The controller class {@link createSpaController} returns, with the handler of the app's assets
 */
export interface SpaControllerType extends Type<unknown> {
  /**
   * The headers of the pages (and of `.html` assets)
   */
  readonly headers: Readonly<Record<string, string>>;

  /**
   * Serves the build's files with `express.static`: names with a content hash cached for a year as `immutable`, others
   * revalidated (`no-cache`), never a folder's `index.html`, and `.html` files with the page {@link headers}.
   * Requests for other paths go on to the routes. Use it before the routes, e.g. in `handlers` of `bootstrapService` or with
   * `app.use()`.
   */
  assets(): RequestHandler;
}
