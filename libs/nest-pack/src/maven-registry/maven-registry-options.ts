import type { INestApplicationContext, InjectionToken, NestMiddleware, Type } from '@nestjs/common';
import type { RequestHandler } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { Configured } from '../internal/configured';
import type { AuthLockoutOptions } from '../internal/registry/auth-lockout';
import type { StreamedArtifactStorage } from './artifact-storage';
import type { MavenPackageStore } from './maven-package-store';

/**
 * The client of a registry request
 */
export interface MavenClient {
  /** Its IP, as Express reads it (so set `trust proxy` behind a proxy) */
  ip: string;

  /** Its `User-Agent`, if any, e.g. `Gradle/9.4.1 (…)` */
  userAgent: string | undefined;
}

/**
 * A file a reader downloaded, for `downloaded`
 */
export interface MavenDownload<Reader> extends MavenClient {
  /** The package: its group and artifact id, e.g. `com.acme:sdk` */
  name: string;

  /** The version */
  version: string;

  /** The file, e.g. `sdk-1.2.3.aar` or `sdk-1.2.3-sources.jar` */
  file: string;

  /** The reader `authenticate` gave */
  reader: Reader;
}

/**
 * An option of `createMavenRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('MAVEN_MAX_FILE_BYTES')`
 */
export type MavenRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = Configured<T, InjectedDependencies<Tokens>>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product. Gradle and Maven show them as the reason
 * of the status, where only ASCII characters arrive.
 */
export interface MavenUnauthorizedMessages {
  /**
   * The message of a request without credentials
   *
   * @default 'Authentication required: add your token as the password of the repository'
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
 * Options of `createMavenRegistry`
 */
export interface MavenRegistryOptions<Reader, Tokens extends readonly InjectionToken[]> {
  /**
   * Providers the callbacks receive after their own arguments, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * The URL of the repository in Gradle and Maven, e.g. `https://maven.example.com/`, or
   * `https://api.example.com/maven/`. Requests for its host and under its path are the registry's; every other request
   * passes through to the app. Read once, when the registry is created.
   */
  url: (...dependencies: InjectedDependencies<Tokens>) => string;

  /**
   * The groups the registry serves, each with its subgroups: `['com.acme']` also serves `com.acme.android`. Packages of
   * other groups are not found and can't be published.
   */
  groups: readonly string[];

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
   * @param credential The password of the repository's credentials; the user name is not looked at
   * @param client The client's IP and user agent
   * @param dependencies The instances of the `inject` tokens
   */
  authenticate: (credential: string, client: MavenClient, ...dependencies: InjectedDependencies<Tokens>) => Reader | null | undefined | Promise<Reader | null | undefined>;

  /**
   * Whether a reader may read a package, by its group and artifact id (`com.acme:sdk`). A package it may not read is
   * not found (**404**), as one that doesn't exist. The publisher reads every package.
   *
   * @default every reader reads every package
   */
  canRead?: (reader: Reader, name: string, ...dependencies: InjectedDependencies<Tokens>) => boolean | Promise<boolean>;

  /**
   * Where the versions are kept. Called once, when the registry is created.
   */
  store: (...dependencies: InjectedDependencies<Tokens>) => MavenPackageStore;

  /**
   * Where the files are kept, e.g. a `FilesystemArtifactStorage`; it can be the one of an npm registry. Called once,
   * when the registry is created.
   */
  artifacts: (...dependencies: InjectedDependencies<Tokens>) => StreamedArtifactStorage;

  /**
   * Records a reader's download, e.g. to spot shared tokens; runs before the file is sent. Called for the files with
   * content (AAR, JAR, sources), not for POMs, module metadata, checksums, signatures or the rest of an interrupted
   * download. An error is logged and the download goes on. The publisher's downloads are not recorded.
   */
  downloaded?: (download: MavenDownload<Reader>, ...dependencies: InjectedDependencies<Tokens>) => unknown;

  /**
   * The realm of the `WWW-Authenticate` challenge of **401** answers, e.g. the product's name. A value, or read from
   * the `inject` providers once.
   *
   * @default 'maven'
   */
  realm?: MavenRegistryConfigured<string, Tokens>;

  /**
   * The messages of **401** answers. A value, or read from the `inject` providers once; a message left out keeps its
   * default.
   *
   * @default see {@link MavenUnauthorizedMessages}
   */
  unauthorized?: MavenRegistryConfigured<MavenUnauthorizedMessages, Tokens>;

  /**
   * The largest file that can be published, in bytes; larger ones answer **413**. A value, or read from the `inject`
   * providers once.
   *
   * @default 256 MiB
   */
  maxFileBytes?: MavenRegistryConfigured<number, Tokens>;

  /**
   * After how many milliseconds without an upload a publish that never ended counts as given up. Until then, another
   * content for a file of the same version answers **409**. A value, or read from the `inject` providers once.
   *
   * @default 10 minutes
   */
  abandonedAfter?: MavenRegistryConfigured<number, Tokens>;

  /**
   * Failed sign-ins allowed per IP before further attempts answer **429**. A value, or read from the `inject`
   * providers once.
   *
   * @default 20 within 15 minutes
   */
  lockout?: MavenRegistryConfigured<AuthLockoutOptions, Tokens>;
}

/**
 * An instance of the middleware class `createMavenRegistry` returns, as the app injects it
 */
export interface MavenRegistryMiddleware extends NestMiddleware {
  /**
   * Resolves when the artifact storage can store new files (`checkWritable` of the `artifacts`), rejects when it
   * can't: for the app's health check
   */
  checkWritable(): Promise<void>;
}

/**
 * The middleware class `createMavenRegistry` returns
 */
export interface MavenRegistryType extends Type<MavenRegistryMiddleware> {
  /**
   * The registry as an Express handler of the app's instance, for `app.use()` before the app's body parsers, CORS
   * and routes
   *
   * @param app The app, with the registry among its providers
   * @returns The handler
   */
  handler(app: INestApplicationContext): RequestHandler;
}
