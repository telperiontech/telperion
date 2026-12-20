import { type INestApplicationContext, Logger, type NestMiddleware, type Type, ValidationPipe, VERSION_NEUTRAL, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { parseTrustProxy } from '@telperion/node-utils/env';
import cookieParser from 'cookie-parser';
import type { Express, RequestHandler } from 'express';
import helmet from 'helmet';

import type { ServiceBootstrapEnv, ServiceBootstrapOptions } from './service-bootstrap-options';

/**
 * #### Bootstrap Service
 *
 * Creates and starts the HTTP app of a NestJS service (Express) with the usual setup:
 *
 * - `trust proxy` from `TRUST_PROXY` (default: the first hop), for services behind a reverse proxy
 * - `helmet` (without a `Content-Security-Policy`, see `helmet`), signed cookies with `COOKIE_SECRET`, and CORS with
 *   credentials for the comma-separated `CORS_ORIGINS`, exposing the `exposedHeaders` (or the `cors` given)
 * - a global `ValidationPipe` (`whitelist`, `transform`)
 * - the `handlers` before the body parsers and routes, e.g. the assets of a single-page app or an npm registry
 * - URI versioning with `apiVersion`, shutdown hooks
 * - `GET /health` answering `{ "status": "ok" }`, and the API document (Swagger UI) at `/docs`, with bearer auth
 *
 * It listens on `PORT`, or else `defaultPort`, keeps idle connections open for `keepAliveTimeout` (default 120 s, longer
 * than the proxies in front reuse them), and answers the started app.
 *
 * * * *
 * Example:
 * ```typescript
 * // main.ts
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 *
 * await bootstrapService(AppModule, {
 *   title: 'Accounts',
 *   description: 'OpenID Connect provider: accounts, sign-in, tokens.',
 *   defaultPort: 3000,
 *   handlers: [WebController.assets()],
 * });
 * ```
 * * * *
 * @param module The service's root module
 * @param options The service's name, port and setup
 * @returns The app, listening
 */
export async function bootstrapService(module: Type<unknown>, options: ServiceBootstrapOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(module, options.application);
  const env: ServiceBootstrapEnv = options.env ?? process.env;
  const port = Number.parseInt(env.PORT || String(options.defaultPort), 10);
  const docsPath = options.docsPath ?? 'docs';
  const keepAliveTimeout = options.keepAliveTimeout ?? bootstrapService.KEEP_ALIVE_TIMEOUT;

  app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY) ?? 1);
  app.use(helmet({ contentSecurityPolicy: false, ...options.helmet }));
  app.use(cookieParser(env.COOKIE_SECRET || undefined));
  app.enableCors(options.cors ?? { origin: bootstrapService.corsOrigins(env.CORS_ORIGINS), credentials: true, exposedHeaders: [...(options.exposedHeaders ?? [])] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, ...options.validation }));
  (options.handlers ?? []).forEach(handler => app.use(bootstrapService.handlerOf(app, handler)));
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: options.apiVersion ?? VERSION_NEUTRAL });
  app.enableShutdownHooks();
  (app.getHttpAdapter().getInstance() as Express).get('/health', (_request, response) => void response.json({ status: 'ok' }));

  SwaggerModule.setup(
    docsPath,
    app,
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle(options.title)
        .setDescription(options.description)
        .setVersion(options.documentVersion ?? '1.0')
        .addBearerAuth()
        .build(),
    ),
  );

  Object.assign(await app.listen(port), { keepAliveTimeout, headersTimeout: options.headersTimeout ?? keepAliveTimeout + 1_000 });
  new Logger(options.title).log(`Listening on ${await app.getUrl()} (API document at /${docsPath})`);

  return app;
}

/**
 * The browser origins of a comma-separated list, e.g. `CORS_ORIGINS`: trimmed, without empty entries
 *
 * @param list The list, e.g. `'https://app.example.com, https://admin.example.com'`
 * @returns The origins
 */
bootstrapService.corsOrigins = (list: string | undefined): string[] =>
  (list ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

/**
 * The default `keepAliveTimeout`, in milliseconds: 120 s, longer than the reverse proxies in front (frp 60 s, Traefik
 * 90 s) keep idle connections to reuse them
 */
bootstrapService.KEEP_ALIVE_TIMEOUT = 120_000;

/**
 * A handler of `handlers` as an Express handler: a middleware class as the app's instance of it, a function as it is
 *
 * @param app The app
 * @param handler An Express handler, or a middleware class among the app's providers
 * @returns The Express handler
 */
bootstrapService.handlerOf = (app: INestApplicationContext, handler: RequestHandler | Type<NestMiddleware>): RequestHandler => {
  const middleware = typeof (handler.prototype as Partial<NestMiddleware> | undefined)?.use === 'function' ? app.get(handler as Type<NestMiddleware>) : undefined;

  return middleware ? (request, response, next) => middleware.use(request, response, next) : (handler as RequestHandler);
};
