import type { NestApplicationOptions, ValidationPipeOptions } from '@nestjs/common';
import type { RequestHandler } from 'express';
import type { HelmetOptions } from 'helmet';

/**
 * The environment variables {@link bootstrapService} reads
 */
export interface ServiceBootstrapEnv {
  /** The port to listen on; {@link ServiceBootstrapOptions.defaultPort} when unset */
  PORT?: string;
  /** The secret of signed cookies (`cookie-parser`); unsigned cookies only when unset */
  COOKIE_SECRET?: string;
  /** The browser origins allowed by CORS (with credentials), comma-separated; none when unset */
  CORS_ORIGINS?: string;
  /** Express' `trust proxy`, as `parseTrustProxy` of `@telperion/node-utils/env` reads it; `1` (the first hop) when unset */
  TRUST_PROXY?: string;
}

/**
 * Options of {@link bootstrapService}
 */
export interface ServiceBootstrapOptions {
  /** The service's name: the title of its API document, e.g. `Accounts` */
  title: string;

  /** One line about the service, for its API document */
  description: string;

  /** The port when `PORT` is unset */
  defaultPort: number;

  /**
   * Serves every route under `/v<version>` (URI versioning), e.g. `'1'` for a public API. `/health` and the API
   * document stay unversioned.
   *
   * @default unversioned routes
   */
  apiVersion?: string;

  /**
   * The version of the API document
   *
   * @default '1.0'
   */
  documentVersion?: string;

  /**
   * Where the API document is served (Swagger UI; the JSON at `<path>-json`)
   *
   * @default 'docs'
   */
  docsPath?: string;

  /**
   * Answer headers that browsers on the `CORS_ORIGINS` may read (`Access-Control-Expose-Headers`), e.g.
   * `['ETag', 'Idempotent-Replayed']`
   *
   * @default none
   */
  exposedHeaders?: readonly string[];

  /**
   * How long, in milliseconds, an idle keep-alive connection stays open (`server.keepAliveTimeout`). Keep it longer
   * than any reverse proxy in front reuses its idle connections (e.g. frp 60 s, Traefik 90 s), so the proxy, not the
   * service, closes them: a request the proxy sends on a connection the service is closing fails at the proxy.
   *
   * @default 120_000 (Node's own default is 5 s)
   */
  keepAliveTimeout?: number;

  /**
   * How long, in milliseconds, the server waits for a request's headers (`server.headersTimeout`). It has to be
   * longer than `keepAliveTimeout`, or Node may drop a reused connection while its next request arrives.
   *
   * @default keepAliveTimeout + 1_000
   */
  headersTimeout?: number;

  /**
   * Express handlers that run before the routes, on every path, e.g. `assets()` of `createSpaController`
   */
  handlers?: readonly RequestHandler[];

  /**
   * Where `PORT`, `COOKIE_SECRET`, `CORS_ORIGINS` and `TRUST_PROXY` are read from, once the module is created (so
   * after `ConfigModule.forRoot()` loaded its `.env` file)
   *
   * @default process.env
   */
  env?: ServiceBootstrapEnv;

  /**
   * Options of `helmet`, over the default `{ contentSecurityPolicy: false }` (an API answers JSON; pages set their own
   * policy, as `createSpaController` does)
   */
  helmet?: HelmetOptions;

  /**
   * Options of the global `ValidationPipe`, over the default `{ whitelist: true, transform: true }`
   */
  validation?: ValidationPipeOptions;

  /**
   * Options of `NestFactory.create`, e.g. `{ logger: false }` in tests or `{ bufferLogs: true }` with a logger of
   * your own
   */
  application?: NestApplicationOptions;
}
