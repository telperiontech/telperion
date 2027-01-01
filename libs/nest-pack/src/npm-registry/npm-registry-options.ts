import type { InjectionToken } from '@nestjs/common';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { ArtifactStorage } from './artifact-storage';
import type { NpmPackageStore } from './npm-package-store';
import type { RegistryConfigured, RegistryDownloadRecord, RegistryMiddlewareInstance, RegistryMiddlewareType, RegistryOptions, RegistryUnauthorizedMessages } from '../internal/registry/registry-options';
import type { RegistryPrincipal } from '../internal/registry/registry-publisher';
import type { RegistryClient } from '../internal/registry/registry-sign-in';

/**
 * The client of a registry request
 */
export type NpmClient = RegistryClient;

/**
 * Who a registry request signed in as: the publisher (with the publish token), or a reader `authenticate` accepted
 */
export type NpmPrincipal<Reader> = RegistryPrincipal<Reader>;

/**
 * A tarball a reader downloaded, for `downloaded`
 */
export type NpmDownload<Reader> = RegistryDownloadRecord<Reader>;

/**
 * An option of `createNpmRegistry` given as a value, or read from the `inject` providers when the registry is
 * created, e.g. `(config: ConfigService) => config.get('REGISTRY_MAX_PUBLISH_BYTES')`
 */
export type NpmRegistryConfigured<T, Tokens extends readonly InjectionToken[]> = RegistryConfigured<T, Tokens>;

/**
 * The messages of the registry's **401** answers, e.g. naming the product: `'Add your Acme token to .npmrc'`
 */
export type NpmUnauthorizedMessages = RegistryUnauthorizedMessages;

/**
 * Options of `createNpmRegistry`
 */
export interface NpmRegistryOptions<Reader, Tokens extends readonly InjectionToken[]>
  extends RegistryOptions<Reader, Tokens, NpmPackageStore, ArtifactStorage, NpmDownload<Reader>> {
  /**
   * The scopes the registry serves, e.g. `['@acme']`: packages of other scopes are not found and can't be published
   */
  scopes: readonly string[];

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
   * The largest publish (or dist-tag) body in bytes; larger ones answer **413**. A value, or read from the `inject`
   * providers once.
   *
   * @default 50 MiB
   */
  maxPublishBytes?: NpmRegistryConfigured<number, Tokens>;
}

/**
 * An instance of the middleware class `createNpmRegistry` returns, as the app injects it
 */
export type NpmRegistryMiddleware = RegistryMiddlewareInstance;

/**
 * The middleware class `createNpmRegistry` returns
 */
export type NpmRegistryType = RegistryMiddlewareType;
