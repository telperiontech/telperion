import type { INestApplicationContext, InjectionToken, NestMiddleware, Type } from '@nestjs/common';
import type { RequestHandler } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { Configured } from '../internal/configured';
import type { AuthLockoutOptions } from '../internal/registry/auth-lockout';
import type { StreamedArtifactStorage } from './artifact-storage';
import type { SwiftPackageStore } from './swift-package-store';

/**
 * The client of a registry request
 */
export interface SwiftClient {
  /** Its IP, as Express reads it (so set `trust proxy` behind a proxy) */
  ip: string;

  /** Its `User-Agent`, if any, e.g. `SwiftPackageManager/6.1.0` */
  userAgent: string | undefined;
}

/**
 * A source archive a reader downloaded, for `downloaded`
 */
export interface SwiftDownload<Reader> extends SwiftClient {
  /** The package in lower case, e.g. `acme.sdk` */
  name: string;

  /** The version */
  version: string;

  /** The reader `authenticate` gave */
  reader: Reader;
}

/**
 * An option of `createSwiftRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('SWIFT_MAX_ARCHIVE_BYTES')`
 */
export type SwiftRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = Configured<T, InjectedDependencies<Tokens>>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product. `swift` and Xcode show them.
 */
export interface SwiftUnauthorizedMessages {
  /**
   * The message of a request without credentials
   *
   * @default 'Authentication required: sign in with your token'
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
 * Options of `createSwiftRegistry`
 */
export interface SwiftRegistryOptions<Reader, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers the callbacks receive after their own arguments, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The URL clients set for the scope, e.g. `https://swift.example.com/`, or `https://api.example.com/swift/`. Requests for its host and under its path are the registry's; every other request
   * passes through to the app. Read once, when the registry is created.
   */
  url: (...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * The scopes the registry serves, e.g. `['acme']` for `acme.sdk`, in upper or lower case. Packages of other scopes
   * are not found and can't be published.
   */
  scopes: readonly string[];

  /**
   * The token CI publishes with; the only one that may publish. Without one (`undefined` or `''`), publishing is
   * refused. A token shorter than 32 characters throws when the registry is created. Read once.
   */
  publishToken: (...dependencies: InjectedDependencies<Tokens>) => string | undefined;

  /**
   * Who a credential that is not the publish token belongs to, e.g. a customer's token looked up by its hash, its
   * expiry and revocation checked. Asked on every request, and resolving a package takes several:
   * - a reader: may read the packages `canRead` allows
   * - `undefined` or `null`: **401**, counted against the client's IP (see `lockout`)
   *
   * @param credential The bearer token, or the password of `Basic` credentials; the user name is not looked at
   * @param client The client's IP and user agent
   * @param dependencies The instances of the `inject` tokens
   */
  authenticate: (credential: string, client: SwiftClient, ...dependencies: InjectedDependencies<Tokens>) => Reader | null | undefined | Promise<Reader | null | undefined>;

  /**
   * Whether a reader may read a package, by its scope and name in lower case (`acme.sdk`). A package it may not read is
   * not found (**404**), as one that doesn't exist. The publisher reads every package.
   *
   * @default every reader reads every package
   */
  canRead?: (reader: Reader, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * Where the versions are kept. Called once, when the registry is created.
   */
  store: (...dependencies: InjectedDependencies<Tokens>) => SwiftPackageStore;

  /**
   * Where the archives are kept, e.g. a `FilesystemArtifactStorage`; it can be the one of an npm or Maven registry. Called once,
   * when the registry is created.
   */
  artifacts: (...dependencies: InjectedDependencies<Tokens>) => StreamedArtifactStorage;

  /**
   * Records a reader's download, e.g. to spot shared tokens; runs before the archive is sent. Not called for manifests,
   * metadata or the rest of an interrupted download. An error is logged and the download goes on. The publisher's downloads are not recorded.
   */
  downloaded?: (download: SwiftDownload<Reader>, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The realm of the `WWW-Authenticate` challenge of **401** answers, e.g. the product's name. A value, or read from
   * the `inject` providers once.
   *
   * @default 'swift'
   */
  realm?: SwiftRegistryConfigured<string, Tokens>;

  /**
   * The messages of **401** answers. A value, or read from the `inject` providers once; a message left out keeps its
   * default.
   *
   * @default see {@link SwiftUnauthorizedMessages}
   */
  unauthorized?: SwiftRegistryConfigured<SwiftUnauthorizedMessages, Tokens>;

  /**
   * The largest source archive that can be published, in bytes; larger ones answer **413**. A value, or read from the `inject`
   * providers once.
   *
   * @default 256 MiB
   */
  maxArchiveBytes?: SwiftRegistryConfigured<number, Tokens>;

  /**
   * Failed sign-ins allowed per IP before further attempts answer **429**. A value, or read from the `inject`
   * providers once.
   *
   * @default 20 within 15 minutes
   */
  lockout?: SwiftRegistryConfigured<AuthLockoutOptions, Tokens>;
}

/**
 * An instance of the middleware class `createSwiftRegistry` returns, as the app injects it
 */
export interface SwiftRegistryMiddleware extends NestMiddleware {
  /**
   * Resolves when the artifact storage can store new files (`checkWritable` of the `artifacts`), rejects when it
   * can't: for the app's health check
   */
  checkWritable(): Promise<void>;
}

/**
 * The middleware class `createSwiftRegistry` returns
 */
export interface SwiftRegistryType extends Type<SwiftRegistryMiddleware> {
  /**
   * The registry as an Express handler of the app's instance, for `app.use()` before the app's body parsers, CORS
   * and routes
   *
   * @param app The app, with the registry among its providers
   * @returns The handler
   */
  handler(app: INestApplicationContext): RequestHandler;
}
