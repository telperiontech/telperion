import { randomUUID } from 'node:crypto';

import type { Logger } from '@nestjs/common';
import { collectBytes } from '@telperion/js-utils/bytes/collect-bytes';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import type { Request } from 'express';

import { RegistryUpload } from '../internal/registry/registry-upload';
import type { StreamedArtifactStorage } from './artifact-storage';
import { MultipartBody } from './multipart-body';
import { SwiftArchive } from './swift-archive';
import { type SwiftPackageStore, type SwiftSignature, type SwiftVersion, SwiftVersionExistsError } from './swift-package-store';
import type { SwiftPath } from './swift-path';
import { SwiftRegistryError } from './swift-registry-error';
import { SwiftRepository } from './swift-repository';

/**
 * What a {@link SwiftPublications} needs from its registry
 */
export interface SwiftPublicationsOptions {
  store: SwiftPackageStore;
  artifacts: StreamedArtifactStorage;
  logger: Logger;
  /** The largest source archive in bytes */
  maxArchiveBytes: number;
}

/** What the parts of a request give a version */
type Parts = Partial<Pick<SwiftVersion, 'size' | 'sha256' | 'metadata'> & { signature: string; metadataSignature: string }>;

/**
 * Turns the one request of a publish into a version. The archive is stored as it arrives, then checked, and only a
 * version that is complete and accepted is recorded; of any other nothing stays.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftPublications {
  /** The largest metadata */
  static readonly #MAX_METADATA_BYTES = 1024 * 1024;
  /** The largest signature: it is a header of the archive's answer, where not much fits */
  static readonly #MAX_SIGNATURE_BYTES = 32 * 1024;
  /** The lines between the parts */
  static readonly #MAX_ENVELOPE_BYTES = 64 * 1024;
  static readonly #SIGNATURE_FORMAT = /^[A-Za-z0-9._-]{1,64}$/;

  readonly #readers: Readonly<Record<string, (content: (limit: number) => AsyncIterable<Buffer>, storageKey: string) => Promise<Parts>>> = {
    'source-archive': async (content, storageKey) => {
      const { size, sha256 } = await RegistryUpload.store(this.options.artifacts, storageKey, content(this.options.maxArchiveBytes));

      return { size, sha256 };
    },
    'source-archive-signature': async content => ({ signature: await SwiftPublications.#base64(content) }),
    metadata: async content => ({ metadata: await SwiftPublications.#metadata(content) }),
    // Signs the bytes of the metadata, which are not kept
    'metadata-signature': async content => ({ metadataSignature: await SwiftPublications.#base64(content) }),
  };

  /**
   * @param options Where the archives and versions go
   */
  constructor(private readonly options: SwiftPublicationsOptions) {}

  static async #base64(content: (limit: number) => AsyncIterable<Buffer>): Promise<string> {
    const limit = SwiftPublications.#MAX_SIGNATURE_BYTES;

    return Buffer.from(await collectBytes(content(limit), { limit })).toString('base64');
  }

  static async #metadata(content: (limit: number) => AsyncIterable<Buffer>): Promise<SwiftVersion['metadata']> {
    const limit = SwiftPublications.#MAX_METADATA_BYTES;
    const text = Buffer.from(await collectBytes(content(limit), { limit })).toString('utf8');
    const value = SwiftPublications.#json(text);

    // Databases refuse a NUL in JSON
    if (typeof value !== 'object' || value === null || Array.isArray(value) || /\\u0000/i.test(text)) {
      throw SwiftRegistryError.rejected('The metadata of the release has to be a JSON object');
    }

    return value as SwiftVersion['metadata'];
  }

  static #json(text: string): unknown {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  static #repositories({ repositoryURLs = [] }: SwiftVersion['metadata']): readonly string[] {
    const keys = Array.isArray(repositoryURLs) ? repositoryURLs.map(url => (typeof url === 'string' ? SwiftRepository.keyOf(url) : undefined)) : [undefined];

    if (keys.includes(undefined)) {
      throw SwiftRegistryError.rejected('The repositoryURLs of the metadata have to be a list of URLs of repositories');
    }

    return [...new Set(keys as string[])];
  }

  /** The signature with its format, which the request has in a header */
  static #signature(signature: string | undefined, metadataSignature: string | undefined, format: string | undefined): SwiftSignature | null {
    const signed = signature !== undefined;

    if (signed !== (format !== undefined) || (metadataSignature !== undefined && !signed) || signature === '' || !SwiftPublications.#SIGNATURE_FORMAT.test(format ?? '-')) {
      throw SwiftRegistryError.badRequest('A signed release has the signature of its source archive and the format in X-Swift-Package-Signature-Format');
    }

    return signature === undefined || format === undefined ? null : { format, base64: signature };
  }

  static #same(version: SwiftVersion, other: SwiftVersion | null | undefined): boolean {
    return version.sha256 === other?.sha256 && jsonEqual(version.metadata, other.metadata) && version.signature?.base64 === other.signature?.base64;
  }

  /**
   * Publishes a version. The one that is there already is fine when it is the same.
   *
   * @param path The version
   * @param request The request
   * @throws {SwiftRegistryError} **409** when the version exists with another content, **400** or **422** when it is
   * not accepted
   */
  async publish(path: SwiftPath, request: Request): Promise<void> {
    const { store, artifacts, logger } = this.options;
    // A key of its own for every upload: one that is refused or interrupted touches nothing that is there
    const storageKey = `swift/${path.folder}/${randomUUID()}.zip`;

    try {
      const version = await this.#receive(path, request, storageKey);
      const published = await store.addVersion(version).then(
        () => version,
        (error: unknown) => (error instanceof SwiftVersionExistsError ? store.version(path.name, path.version) : Promise.reject(error)),
      );

      if (!SwiftPublications.#same(version, published)) {
        throw SwiftRegistryError.conflict(`${path.name} ${path.version} is published and never changes: give this release a version of its own`);
      }
      logger.log(published === version ? `Published ${path.name} ${path.version}` : `${path.name} ${path.version} is already published`);
    } finally {
      // Whatever happened: an archive without a version is of no use, and one with a version stays
      await store
        .version(path.name, path.version)
        .then(recorded => (recorded?.storageKey === storageKey ? undefined : artifacts.delete(storageKey)))
        .catch((error: unknown) => logger.error(`${storageKey} was not removed: ${describeError(error)}`));
    }
  }

  async #receive({ name, version }: SwiftPath, request: Request, storageKey: string): Promise<SwiftVersion> {
    const { artifacts } = this.options;
    const { size, sha256, signature, metadata = {}, metadataSignature } = await this.#parts(request, storageKey);

    if (size === undefined || sha256 === undefined) {
      throw SwiftRegistryError.badRequest('A release needs a source-archive part');
    }

    return {
      name,
      version,
      storageKey,
      size,
      sha256,
      signature: SwiftPublications.#signature(signature, metadataSignature, request.get('x-swift-package-signature-format')),
      manifests: await SwiftArchive.manifests(artifacts, storageKey, size),
      metadata,
      repositories: SwiftPublications.#repositories(metadata),
      publishedAt: new Date(),
    };
  }

  async #parts(request: Request, storageKey: string): Promise<Parts> {
    const names = new Set<string>();
    const received: Parts[] = [];
    const limit = this.options.maxArchiveBytes + SwiftPublications.#MAX_METADATA_BYTES + 2 * SwiftPublications.#MAX_SIGNATURE_BYTES + SwiftPublications.#MAX_ENVELOPE_BYTES;

    for await (const { name, content } of MultipartBody.parts(request.get('content-type'), RegistryUpload.body(request, limit))) {
      const read = Object.hasOwn(this.#readers, name) && !names.has(name) ? this.#readers[name] : undefined;

      if (!read) {
        throw SwiftRegistryError.badRequest(`A release has no ${name} part here, or only one`);
      }
      names.add(name);
      received.push(await read(content, storageKey));
    }

    return Object.assign({}, ...received) as Parts;
  }
}
