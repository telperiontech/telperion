import type { InjectionToken } from '@nestjs/common';

import type { StreamedArtifactStorage } from './artifact-storage';
import type { SwiftPackageStore } from './swift-package-store';
import type { RegistryConfigured, RegistryDownloadRecord, RegistryMiddlewareInstance, RegistryMiddlewareType, RegistryOptions, RegistryUnauthorizedMessages } from '../internal/registry/registry-options';
import type { RegistryClient } from '../internal/registry/registry-sign-in';

/**
 * The client of a registry request
 */
export type SwiftClient = RegistryClient;

/**
 * A source archive a reader downloaded, for `downloaded`
 */
export type SwiftDownload<Reader> = RegistryDownloadRecord<Reader>;

/**
 * An option of `createSwiftRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('SWIFT_MAX_ARCHIVE_BYTES')`
 */
export type SwiftRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = RegistryConfigured<T, Tokens>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product. `swift` and Xcode show them.
 */
export type SwiftUnauthorizedMessages = RegistryUnauthorizedMessages;

/**
 * Options of `createSwiftRegistry`
 */
export interface SwiftRegistryOptions<Reader, Tokens extends readonly InjectionToken[]>
  extends RegistryOptions<Reader, Tokens, SwiftPackageStore, StreamedArtifactStorage, SwiftDownload<Reader>> {
  /**
   * The scopes the registry serves, e.g. `['acme']` for `acme.sdk`, in upper or lower case. Packages of other scopes
   * are not found and can't be published.
   */
  scopes: readonly string[];

  /**
   * The largest source archive that can be published, in bytes; larger ones answer **413**. A value, or read from the `inject`
   * providers once.
   *
   * @default 256 MiB
   */
  maxArchiveBytes?: SwiftRegistryConfigured<number, Tokens>;
}

/**
 * An instance of the middleware class `createSwiftRegistry` returns, as the app injects it
 */
export type SwiftRegistryMiddleware = RegistryMiddlewareInstance;

/**
 * The middleware class `createSwiftRegistry` returns
 */
export type SwiftRegistryType = RegistryMiddlewareType;
