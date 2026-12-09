import type { INestApplication, NestApplicationOptions } from '@nestjs/common';

/**
 * Options of {@link NestFetch.create}: the app's options as for `NestFactory.create`, plus a global prefix
 */
export interface NestFetchOptions extends NestApplicationOptions {
  /**
   * A path every route is under, set with `app.setGlobalPrefix` before the app starts, e.g. the path of a Service
   * Worker's scope plus `api`
   */
  globalPrefix?: string;
}

/**
 * A Nest app started on a {@link FetchHttpAdapter} by {@link NestFetch.create}
 */
export interface NestFetchApp {
  /** The initialized app */
  app: INestApplication;

  /**
   * Answers a web request with the app: the runtime's fetch handler
   *
   * @param request The web request
   * @returns The web response
   */
  handle(request: Request): Promise<Response>;
}
