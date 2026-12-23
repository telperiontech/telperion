import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus, type InjectionToken, Logger, NotFoundException, type Type } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { describeError } from '@telperion/js-utils/error/describe-error';
import type { Request, Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import { createSpaController } from './create-spa-controller';
import type { NotFoundFilterOptions } from './not-found-filter-options';
import { injectDependencies } from '../internal/inject-dependencies';
import { pageHeaders } from '../internal/page-headers';

/**
 * #### Create Not Found Filter
 *
 * Creates an exception filter that answers a **404** with an HTML page when a browser opens the address, and with
 * Nest's JSON for everyone else:
 *
 * - a request that prefers HTML to JSON (`Accept: text/html,…`) gets the `page`, with status 404 and the headers of
 *   {@link createSpaController}'s pages: never cached, `Referrer-Policy: no-referrer`, a strict `Content-Security-Policy`
 * - other requests (`application/json`, any type, no `Accept`) get the JSON they got without the filter: Nest's for
 *   an unknown address, a route's own `NotFoundException` body as it is
 *
 * Both answers carry `Vary: Accept`, so a cache keeps them apart. `page` receives the `inject` providers, like a
 * factory provider's `useFactory`. Provide the filter as `APP_FILTER` for the whole app, or put it on a controller
 * with `@UseFilters()`. HTTP on Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { APP_FILTER } from '@nestjs/core';
 * import { createNotFoundFilter } from '@telperion/nest-pack/spa';
 *
 * export const NotFoundFilter = createNotFoundFilter({
 *   inject: [Pages],
 *   page: (request, pages: Pages) => pages.notFound(),
 * });
 *
 * @Module({ providers: [Pages, { provide: APP_FILTER, useClass: NotFoundFilter }] })
 * export class AppModule {}
 * ```
 * * * *
 * @param options The page, the providers it needs, and its headers
 * @returns An exception filter class for `NotFoundException`
 */
export function createNotFoundFilter<const Tokens extends readonly InjectionToken[] = []>(
  options: NotFoundFilterOptions<Tokens> = {},
): Type<ExceptionFilter<NotFoundException>> {
  const { inject = [], page = () => createNotFoundFilter.PAGE, contentSecurityPolicy = createSpaController.CONTENT_SECURITY_POLICY } = options;
  const headers = pageHeaders(contentSecurityPolicy, options.headers);

  @Catch(NotFoundException)
  class NotFoundFilter extends BaseExceptionFilter<NotFoundException> {
    private static readonly pageLogger = new Logger('NotFoundFilter');

    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      super();
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    /** Nest does not wait for a filter, so a failure of `page` is answered here */
    override async catch(exception: NotFoundException, host: ArgumentsHost): Promise<void> {
      const http = host.switchToHttp();
      const request = http.getRequest<Request>();
      const response = http.getResponse<Response>();

      if (response.headersSent) {
        return super.catch(exception, host);
      }

      response.vary('Accept');

      if (request.accepts(['json', 'html']) !== 'html') {
        return super.catch(exception, host);
      }

      try {
        const html = await page(request, ...this.dependencies);

        response.status(HttpStatus.NOT_FOUND).set(headers).type('html').send(html);
      } catch (error) {
        NotFoundFilter.pageLogger.error(`The 404 page failed: ${describeError(error)}`);
        super.catch(exception, host);
      }
    }
  }

  injectDependencies(NotFoundFilter, inject);

  return NotFoundFilter;
}

/**
 * The default page of {@link createNotFoundFilter}
 */
createNotFoundFilter.PAGE = '<!doctype html><title>Page not found</title><p>There is no page at this address.</p>';
