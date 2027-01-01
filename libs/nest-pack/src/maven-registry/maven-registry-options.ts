import type { InjectionToken } from '@nestjs/common';

import type { StreamedArtifactStorage } from './artifact-storage';
import type { MavenPackageStore } from './maven-package-store';
import type { RegistryConfigured, RegistryDownloadRecord, RegistryMiddlewareInstance, RegistryMiddlewareType, RegistryOptions, RegistryUnauthorizedMessages } from '../internal/registry/registry-options';
import type { RegistryClient } from '../internal/registry/registry-sign-in';

/**
 * The client of a registry request
 */
export type MavenClient = RegistryClient;

/**
 * A file a reader downloaded, for `downloaded`: AARs, JARs and sources
 */
export interface MavenDownload<Reader> extends RegistryDownloadRecord<Reader> {
  /** The file, e.g. `sdk-1.2.3.aar` or `sdk-1.2.3-sources.jar` */
  file: string;
}

/**
 * An option of `createMavenRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('MAVEN_MAX_FILE_BYTES')`
 */
export type MavenRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = RegistryConfigured<T, Tokens>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product. Gradle and Maven show them as the reason
 * of the status, where only ASCII characters arrive.
 */
export type MavenUnauthorizedMessages = RegistryUnauthorizedMessages;

/**
 * Options of `createMavenRegistry`
 */
export interface MavenRegistryOptions<Reader, Tokens extends readonly InjectionToken[]>
  extends RegistryOptions<Reader, Tokens, MavenPackageStore, StreamedArtifactStorage, MavenDownload<Reader>> {
  /**
   * The groups the registry serves, each with its subgroups: `['com.acme']` also serves `com.acme.android`. Packages of
   * other groups are not found and can't be published.
   */
  groups: readonly string[];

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
}

/**
 * An instance of the middleware class `createMavenRegistry` returns, as the app injects it
 */
export type MavenRegistryMiddleware = RegistryMiddlewareInstance;

/**
 * The middleware class `createMavenRegistry` returns
 */
export type MavenRegistryType = RegistryMiddlewareType;
