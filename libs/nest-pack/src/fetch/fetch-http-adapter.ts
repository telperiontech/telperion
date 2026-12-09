import { RequestMethod } from '@nestjs/common';
import { AbstractHttpAdapter } from '@nestjs/core';

import type { FetchReply } from './fetch-reply';
import type { FetchRequest } from './fetch-request';
import { FetchRouter, type FetchErrorHandler, type FetchHandler } from './fetch-router';

/**
 * #### Fetch HTTP Adapter
 *
 * A Nest HTTP adapter for fetch runtimes: Service Workers, Cloudflare Workers, Deno, Bun. There is no Node server
 * and no `listen()`: the runtime hands web `Request`s to {@link FetchHttpAdapter.handle}, and Nest answers them with
 * web `Response`s. Routes, guards, interceptors, pipes, exception filters and middleware run as on Express; routes use
 * Nest's path syntax.
 *
 * Requests reach Nest as a {@link FetchRequest} (`headers`, `query`, `params`, `body`, … as on Express; the web
 * request is `raw`), replies as a {@link FetchReply}. JSON and URL-encoded bodies are parsed, other bodies are text.
 * Replies are JSON, text or empty.
 *
 * Not supported: streamed replies (`StreamableFile`, `@Sse()`, returned streams; they need Node streams), views,
 * static assets, CORS (a fetch runtime usually answers its own origin), header and media-type versioning (URI
 * versioning works), and cookies (`@Cookies()` reads nothing). Use {@link NestFetch.create} to start an app on it.
 *
 * * * *
 * Example:
 * ```typescript
 * import { NestFactory } from '@nestjs/core';
 * import { FetchHttpAdapter } from '@telperion/nest-pack/fetch';
 *
 * const adapter = new FetchHttpAdapter();
 * const app = await NestFactory.create(AppModule, adapter, { logger: console, abortOnError: false });
 * await app.init();
 *
 * self.addEventListener('fetch', event => event.respondWith(adapter.handle(event.request)));
 * ```
 */
export class FetchHttpAdapter extends AbstractHttpAdapter<null, FetchRequest, FetchReply> {
  constructor() {
    super(new FetchRouter());
  }

  /**
   * Answers a web request with the app: the runtime's fetch handler. The app must be initialized (`app.init()`).
   *
   * @param request The web request
   * @returns The web response, once Nest sent its reply
   */
  handle(request: Request): Promise<Response> {
    return this.router.handle(request);
  }

  private get router(): FetchRouter {
    return this.getInstance<FetchRouter>();
  }

  initHttpServer(): void {
    this.httpServer = null;
  }

  close(): void {
    return undefined;
  }

  getType(): string {
    return 'fetch';
  }

  getRequestHostname(request: FetchRequest): string {
    return request.hostname;
  }

  getRequestMethod(request: FetchRequest): string {
    return request.method;
  }

  getRequestUrl(request: FetchRequest): string {
    return request.url;
  }

  status(reply: FetchReply, statusCode: number): void {
    reply.status = statusCode;
  }

  reply(reply: FetchReply, body: unknown, statusCode?: number): void {
    reply.status = statusCode ?? reply.status;
    reply.send(body);
  }

  end(reply: FetchReply, message?: string): void {
    reply.send(message);
  }

  redirect(reply: FetchReply, statusCode: number, url: string): void {
    reply.status = statusCode;
    reply.headers.set('location', url);
    reply.send(undefined);
  }

  isHeadersSent(reply: FetchReply): boolean {
    return reply.sent;
  }

  getHeader(reply: FetchReply, name: string): string | null {
    return reply.headers.get(name);
  }

  setHeader(reply: FetchReply, name: string, value: string): void {
    reply.headers.set(name, value);
  }

  appendHeader(reply: FetchReply, name: string, value: string): void {
    reply.headers.append(name, value);
  }

  setErrorHandler(handler: FetchErrorHandler): void {
    this.router.error = handler;
  }

  setNotFoundHandler(handler: FetchHandler): void {
    this.router.notFound = handler;
  }

  /** Bodies are read with the request, see {@link FetchRequest.body} */
  registerParserMiddleware(): void {
    return undefined;
  }

  /** A fetch runtime usually answers its own origin; set CORS headers in middleware otherwise */
  enableCors(): void {
    return undefined;
  }

  /**
   * Mounts Nest middleware as Express does: for every method (`RequestMethod.ALL`) by path prefix unless the path ends
   * with Nest's exact-match marker `$`, for one method on the whole path
   */
  createMiddlewareFactory(requestMethod: RequestMethod): (path: string, callback: Function) => void {
    // `forRoutes('path')` passes -1, which Nest also reads as every method
    const method = RequestMethod[requestMethod] ?? 'ALL';

    return (path, callback) =>
      this.router.register(method === 'ALL' ? '*' : method, path.replace(/\$$/, ''), callback as FetchHandler, method !== 'ALL' || path.endsWith('$'));
  }

  /** Nest asks for a version filter only for header, media-type and custom versioning; URI versioning needs none */
  applyVersionFilter(): never {
    throw new Error('FetchHttpAdapter supports URI versioning only');
  }

  useStaticAssets(): never {
    throw new Error('FetchHttpAdapter serves no static assets');
  }

  setViewEngine(): never {
    throw new Error('FetchHttpAdapter renders no views');
  }

  render(): never {
    throw new Error('FetchHttpAdapter renders no views');
  }
}
