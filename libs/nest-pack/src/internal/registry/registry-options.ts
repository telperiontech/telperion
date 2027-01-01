import type { INestApplicationContext, InjectionToken, NestMiddleware, Type } from '@nestjs/common';
import type { RequestHandler } from 'express';

import type { InjectedDependencies } from '../../access/access-guard-options';
import type { Configured } from '../configured';
import type { ArtifactStorage } from './artifact-storage';
import type { AuthLockoutOptions } from './auth-lockout';
import type { RegistryClient } from './registry-sign-in';

/**
 * An option of a registry given as a value, or read from the `inject` providers when the registry is created
 */
export type RegistryConfigured<T, Tokens extends readonly InjectionToken[]> = Configured<T, InjectedDependencies<Tokens>>;

/**
 * What a reader downloaded, for `downloaded`
 */
export interface RegistryDownloadRecord<Reader> extends RegistryClient {
  /** The package, as `canRead` gets it */
  name: string;

  /** The version */
  version: string;

  /** The reader `authenticate` gave */
  reader: Reader;
}

/**
 * The messages of a registry's **401** answers, e.g. naming the product
 */
export interface RegistryUnauthorizedMessages {
  /**
   * The message of a request without credentials
   *
   * @default the `UNAUTHORIZED.missing` of the registry's factory: that authentication is required, and where the token goes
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
 * The options every registry has, whatever its package format
 */
export interface RegistryOptions<Reader, Tokens extends readonly InjectionToken[], Store, Storage extends ArtifactStorage, Download = RegistryDownloadRecord<Reader>> {
  /**
   * Providers the callbacks receive after their own arguments, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The URL clients are given, e.g. `https://packages.example.com/` for a host of its own, or
   * `https://api.example.com/packages/`. Requests for its host and under its path are the registry's; every other
   * request passes through to the app. Read once, when the registry is created.
   */
  url: (...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * The token CI publishes with; the only one that may publish. Without one (`undefined` or `''`), publishing is
   * refused. A token shorter than 32 characters throws when the registry is created. Read once.
   */
  publishToken: (...dependencies: InjectedDependencies<Tokens>) => string | undefined;

  /**
   * Who a credential that is not the publish token belongs to, e.g. a customer's token looked up by its hash, its
   * expiry and revocation checked. Asked on every request, and resolving a package can take several:
   * - a reader: may read the packages `canRead` allows
   * - `undefined` or `null`: **401**, counted against the client's IP (see `lockout`)
   *
   * @param credential The token from `Authorization`: `Bearer`, or the password of `Basic`, whatever its user name
   * @param client The client's IP and user agent
   * @param dependencies The instances of the `inject` tokens
   */
  authenticate: (credential: string, client: RegistryClient, ...dependencies: InjectedDependencies<Tokens>) => Reader | null | undefined | Promise<Reader | null | undefined>;

  /**
   * Whether a reader may read a package, by its name: `@acme/sdk` of npm, `com.acme:sdk` (group and artifact id) of
   * Maven, `acme.sdk` (scope and name, in lower case) of Swift. A package it may not read is not found (**404**), as
   * one that doesn't exist. The publisher reads every package.
   *
   * @default every reader reads every package
   */
  canRead?: (reader: Reader, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * Where the versions are kept. Called once, when the registry is created.
   */
  store: (...dependencies: InjectedDependencies<Tokens>) => Store;

  /**
   * Where the files are kept, e.g. a `FilesystemArtifactStorage`; registries of several package formats can share
   * one. Called once, when the registry is created.
   */
  artifacts: (...dependencies: InjectedDependencies<Tokens>) => Storage;

  /**
   * Records a reader's download, e.g. to spot shared tokens; runs before the file is sent. Called for packages, not
   * for what describes them (metadata, manifests, checksums, signatures), nor for the rest of an interrupted download.
   * An error is logged and the download goes on: losing one record is better than failing an install. The publisher's
   * downloads are not recorded.
   */
  downloaded?: (download: Download, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The realm of the `WWW-Authenticate` challenge of **401** answers, e.g. the product's name. A value, or read from
   * the `inject` providers once.
   *
   * @default the package format: 'npm', 'maven' or 'swift'
   */
  realm?: RegistryConfigured<string, Tokens>;

  /**
   * The messages of **401** answers, which clients show. A value, or read from the `inject` providers once; a message
   * left out keeps its default.
   */
  unauthorized?: RegistryConfigured<RegistryUnauthorizedMessages, Tokens>;

  /**
   * Failed sign-ins allowed per IP before further attempts answer **429**. A value, or read from the `inject`
   * providers once.
   *
   * @default 20 within 15 minutes
   */
  lockout?: RegistryConfigured<AuthLockoutOptions, Tokens>;
}

/**
 * An instance of a registry's middleware class, as the app injects it
 */
export interface RegistryMiddlewareInstance extends NestMiddleware {
  /**
   * Resolves when the artifact storage can store new files (`checkWritable` of the `artifacts`), rejects when it
   * can't: for the app's health check, e.g. in a health controller that injects the registry
   */
  checkWritable(): Promise<void>;
}

/**
 * A registry's middleware class
 */
export interface RegistryMiddlewareType<Instance extends NestMiddleware = RegistryMiddlewareInstance> extends Type<Instance> {
  /**
   * The registry as an Express handler of the app's instance, for `app.use()` before the app's body parsers, CORS
   * and routes
   *
   * @param app The app, with the registry among its providers
   * @returns The handler
   */
  handler(app: INestApplicationContext): RequestHandler;
}
