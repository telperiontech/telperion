import type { InjectionToken } from '@nestjs/common';
import type { Request } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';

/**
 * Options of {@link createNotFoundFilter}
 */
export interface NotFoundFilterOptions<Tokens extends readonly InjectionToken[]> {
  /**
   * Providers `page` receives after the request, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The HTML of the **404** page. When it fails, the error is logged and the answer is Nest's JSON 404.
   *
   * @param request The HTTP request
   * @param dependencies The instances of the `inject` tokens
   * @default {@link createNotFoundFilter.PAGE}, a short plain page
   */
  page?: (request: Request, ...dependencies: InjectedDependencies<Tokens>) => string | Promise<string>;

  /**
   * The `Content-Security-Policy` of the page
   *
   * @default {@link createSpaController.CONTENT_SECURITY_POLICY}, the policy of the app's pages
   */
  contentSecurityPolicy?: string;

  /**
   * More headers of the page, or other values of the default ones
   * (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`, the `contentSecurityPolicy`)
   */
  headers?: Readonly<Record<string, string>>;
}
