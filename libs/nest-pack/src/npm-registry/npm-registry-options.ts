import type { INestApplicationContext, InjectionToken, NestMiddleware, Type } from '@nestjs/common';
import type { RequestHandler } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { Configured } from '../internal/configured';
import type { AuthLockoutOptions } from '../internal/registry/auth-lockout';
import type { ArtifactStorage } from './artifact-storage';
import type { NpmPackageStore } from './npm-package-store';

/**
 * The client of a registry request
 */
export interface NpmClient {
  /** Its IP, as Express reads it (so set `trust proxy` behind a proxy) */
  ip: string;

  /** Its `User-Agent`, if any */
  userAgent: string | undefined;
}

/**
 * Who a registry request signed in as: the publisher (with the publish token), or a reader `authenticate` accepted
 */
export type NpmPrincipal<Reader> = { kind: 'publisher' } | { kind: 'reader'; reader: Reader };

/**
 * A tarball a reader downloaded, for `downloaded`
 */
export interface NpmDownload<Reader> extends NpmClient {
  /** The package */
  name: string;

  /** The version */
  version: string;

  /** The reader `authenticate` gave */
  reader: Reader;
}

/**
 * An option of {@link createNpmRegistry} given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('REGISTRY_MAX_PUBLISH_BYTES')`
 */
export type NpmRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = Configured<T, InjectedDependencies<Tokens>>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product: `'Add your Acme token to .npmrc'`
 */
export interface NpmUnauthorizedMessages {
  /**
   * The message of a request without a token
   *
   * @default 'Authentication required: add your token to .npmrc'
   */
  missing?: string;

  /**
   * The message of a token that is not the publish token and that `authenticate` refused
   *
   * @default 'Invalid, revoked or expired token'
   */
  invalid?: string;
}

/**
 * Options of {@link createNpmRegistry}
 */
export interface NpmRegistryOptions<Reader, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers the callbacks receive after their own arguments, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The base URL npm is given, e.g. `https://npm.example.com/` for a host of its own, or `https://api.example.com/npm/`.
   * Requests for its host and under its path are the registry's; every other request passes through to the app.
   * Read once, when the registry is created.
   */
  url: (...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * The scopes the registry serves, e.g. `['@acme']`: packages of other scopes are not found and can't be published
   */
  scopes: readonly string[];

  /**
   * The token CI publishes with; the only one that may publish and change dist-tags. Without one (`undefined` or `''`),
   * publishing is refused. A token shorter than 32 characters throws when the registry is created. Read once.
   */
  publishToken: (...dependencies: InjectedDependencies<Tokens>) => string | undefined;

  /**
   * Who a credential that is not the publish token belongs to, e.g. a customer's token looked up by its hash, its
   * expiry and revocation checked:
   * - a reader: may read the packages `canRead` allows
   * - `undefined` or `null`: **401**, counted against the client's IP (see `lockout`)
   *
   * @param credential The token from `Authorization` (`Bearer`, or the password of `Basic`)
   * @param client The client's IP and user agent
   * @param dependencies The instances of the `inject` tokens
   */
  authenticate: (credential: string, client: NpmClient, ...dependencies: InjectedDependencies<Tokens>) => Reader | null | undefined | Promise<Reader | null | undefined>;

  /**
   * Whether a reader may read a package, e.g. one of its product's packages. A package it may not read is not found
   * (**404**), so its existence is not revealed. The publisher reads every package.
   *
   * @default every reader reads every package
   */
  canRead?: (reader: Reader, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * The user name `npm whoami` shows for a reader, e.g. `project-42`
   */
  username: (reader: Reader, ...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * The user name `npm whoami` shows for the publisher. A value, or read from the `inject` providers once.
   *
   * @default 'publisher'
   */
  publisher?: NpmRegistryConfigured<string, Tokens>;

  /**
   * Where the versions and dist-tags are kept. Called once, when the registry is created.
   */
  store: (...dependencies: InjectedDependencies<Tokens>) => NpmPackageStore;

  /**
   * Where the tarballs are kept, e.g. a `FilesystemArtifactStorage`. Called once, when the registry is created.
   */
  artifacts: (...dependencies: InjectedDependencies<Tokens>) => ArtifactStorage;

  /**
   * Records a reader's download, e.g. to spot shared tokens; runs before the tarball is sent. An error is logged and
   * the download goes on: losing one record is better than failing an install. The publisher's downloads are not
   * recorded.
   */
  downloaded?: (download: NpmDownload<Reader>, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The realm of the `WWW-Authenticate` challenge of **401** answers, e.g. the product's name. A value, or read from
   * the `inject` providers once.
   *
   * @default 'npm'
   */
  realm?: NpmRegistryConfigured<string, Tokens>;

  /**
   * The messages of **401** answers, which npm shows, e.g. naming the product. A value, or read from the `inject`
   * providers once; a message left out keeps its default.
   *
   * @default see {@link NpmUnauthorizedMessages}
   */
  unauthorized?: NpmRegistryConfigured<NpmUnauthorizedMessages, Tokens>;

  /**
   * The largest publish (or dist-tag) body in bytes; larger ones answer **413**. A value, or read from the `inject`
   * providers once.
   *
   * @default 50 MiB
   */
  maxPublishBytes?: NpmRegistryConfigured<number, Tokens>;

  /**
   * Failed sign-ins allowed per IP before further attempts answer **429**. A value, or read from the `inject`
   * providers once.
   *
   * @default 20 within 15 minutes
   */
  lockout?: NpmRegistryConfigured<AuthLockoutOptions, Tokens>;
}

/**
 * An instance of the middleware class {@link createNpmRegistry} returns, as the app injects it
 */
export interface NpmRegistryMiddleware extends NestMiddleware {
  /**
   * Resolves when the artifact storage can store new tarballs (`checkWritable` of the `artifacts`), rejects when it
   * can't: for the app's health check, e.g. `this.registry.checkWritable()` in a health controller that injects the
   * registry
   */
  checkWritable(): Promise<void>;
}

/**
 * The middleware class {@link createNpmRegistry} returns
 */
export interface NpmRegistryType extends Type<NpmRegistryMiddleware> {
  /**
   * The registry as an Express handler of the app's instance, for `app.use()` before the app's body parsers, CORS
   * and routes
   *
   * @param app The app, with the registry among its providers
   * @returns The handler
   */
  handler(app: INestApplicationContext): RequestHandler;
}
