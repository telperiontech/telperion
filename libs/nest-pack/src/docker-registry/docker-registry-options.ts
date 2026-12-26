import type { INestApplicationContext, InjectionToken, NestMiddleware, Type } from '@nestjs/common';
import type { RequestHandler } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { Configured } from '../internal/configured';
import type { AuthLockoutOptions } from '../internal/registry/auth-lockout';
import type { ImageSource } from './image-source';

/**
 * The client of a registry request
 */
export interface DockerClient {
  /** Its IP, as Express reads it (so set `trust proxy` behind a proxy) */
  ip: string;

  /** Its `User-Agent`, if any */
  userAgent: string | undefined;
}

/**
 * An image a reader pulled, for `downloaded`
 */
export interface DockerDownload<Reader> extends DockerClient {
  /** The image's name at the gate */
  name: string;

  /** The released tag, e.g. `1.2.3`; also for a pull by digest */
  version: string;

  /** The digest of the image that was pulled: that of the client's platform, not of the index of all platforms */
  digest: string;

  /** The reader `authenticate` gave */
  reader: Reader;
}

/**
 * An option of `createDockerRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => ({ server: config.getOrThrow('SERVER_REPOSITORY') })`
 */
export type DockerRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = Configured<T, InjectedDependencies<Tokens>>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product
 */
export interface DockerUnauthorizedMessages {
  /**
   * The message of a request without credentials
   *
   * @default 'Authentication required: sign in with docker login and your token as the password'
   */
  missing?: string;

  /**
   * The message of a token `authenticate` refused
   *
   * @default 'Invalid, revoked or expired token'
   */
  invalid?: string;
}

/**
 * Options of `createDockerRegistry`
 */
export interface DockerRegistryOptions<Reader, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers the callbacks receive after their own arguments, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The registry's address, a host of its own such as `https://registry.example.com`: Docker knows no registry under
   * a path. Requests for this host are the registry's; every other request passes through to the app. Read once, when
   * the registry is created.
   */
  url: (...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * Where the images are kept, e.g. a `GhcrImageSource`. Called once, when the registry is created.
   */
  source: (...dependencies: InjectedDependencies<Tokens>) => ImageSource;

  /**
   * The images by their name at the gate, each with its repository at the source: `{ server: 'acme-corp/server' }`
   * makes `registry.example.com/server` of `acme-corp/server`. No other image is found. A value, or read from the
   * `inject` providers once.
   */
  images: DockerRegistryConfigured<Readonly<Record<string, string>>, Tokens>;

  /**
   * Who a token belongs to, asked on every request, so a token that ended stops the next pull:
   * - a reader: may pull the images `canPull` allows
   * - `undefined` or `null`: **401**, counted against the client's IP (see `lockout`)
   *
   * Throw a `DockerRegistryError` to refuse with a text of your own, e.g. that the subscription ended.
   *
   * @param credential The password of `docker login`; the user name is not looked at
   * @param client The client's IP and user agent
   * @param dependencies The instances of the `inject` tokens
   */
  authenticate: (credential: string, client: DockerClient, ...dependencies: InjectedDependencies<Tokens>) => Reader | null | undefined | Promise<Reader | null | undefined>;

  /**
   * Whether a reader may pull an image, by its name at the gate. An image it may not pull is not found (**404**), as
   * one that doesn't exist.
   */
  canPull: (reader: Reader, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * Whether a tag is a released version. Any other tag is not found, and neither is a digest no released tag leads to.
   * Asked for every tag of the image when a digest has to be looked for, so it should be quick.
   *
   * @default version tags such as `1.2.3` or `v1.2.3`; not `latest`, `1.2`, `1.2.3-beta.1` or `main`
   */
  isReleased?: (tag: string, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * Records a pull, once per image and not once per layer: when the client reads the image's config, which it does
   * only for an image it doesn't have yet. The pull doesn't wait for it, and an error is only logged.
   */
  downloaded?: (download: DockerDownload<Reader>, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The realm of the `WWW-Authenticate` challenge of **401** answers, e.g. the product's name. A value, or read from
   * the `inject` providers once.
   *
   * @default 'docker'
   */
  realm?: DockerRegistryConfigured<string, Tokens>;

  /**
   * The messages of **401** answers. A value, or read from the `inject` providers once; a message left out keeps its
   * default.
   *
   * @default see {@link DockerUnauthorizedMessages}
   */
  unauthorized?: DockerRegistryConfigured<DockerUnauthorizedMessages, Tokens>;

  /**
   * Failed sign-ins allowed per IP before further attempts answer **429**. A value, or read from the `inject`
   * providers once.
   *
   * @default 20 within 15 minutes
   */
  lockout?: DockerRegistryConfigured<AuthLockoutOptions, Tokens>;
}

/**
 * The middleware class `createDockerRegistry` returns
 */
export interface DockerRegistryType extends Type<NestMiddleware> {
  /**
   * The registry as an Express handler of the app's instance, for `app.use()` before the app's body parsers, CORS
   * and routes
   *
   * @param app The app, with the registry among its providers
   * @returns The handler
   */
  handler(app: INestApplicationContext): RequestHandler;
}
