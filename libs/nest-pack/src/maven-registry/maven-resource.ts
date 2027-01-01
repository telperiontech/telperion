import { Readable } from 'node:stream';

import { type ContentDigests, ContentMeter } from '../internal/registry/content-digests';
import type { RegistryFile } from '../internal/registry/registry-download';
import type { StreamedArtifactStorage } from './artifact-storage';
import type { MavenFile } from './maven-package-store';

/**
 * What the registry answers a path with, of whatever it is made: a stored file, the metadata it writes, or the
 * checksum of either.
 *
 * Internal to this entry point: not exported.
 */
export class MavenResource implements RegistryFile {
  static readonly #TYPES: Readonly<Record<string, string>> = {
    pom: 'application/xml',
    xml: 'application/xml',
    module: 'application/vnd.org.gradle.module+json',
    jar: 'application/java-archive',
  };

  readonly etag: string;
  readonly headers: Readonly<Record<string, string>>;

  /**
   * @param size Its size in bytes
   * @param type Its media type
   * @param modified When it was published
   * @param digests Its digests
   * @param open Reads it, or a part of it
   */
  private constructor(
    readonly size: number,
    readonly type: string,
    readonly modified: Date,
    private readonly digests: ContentDigests,
    readonly open: RegistryFile['open'],
  ) {
    this.etag = digests.sha256;
    // Clients that know these headers don't ask for the checksum files
    this.headers = { 'X-Checksum-Md5': digests.md5, 'X-Checksum-Sha1': digests.sha1, 'X-Checksum-Sha256': digests.sha256, 'X-Checksum-Sha512': digests.sha512 };
  }

  /**
   * @param file A file of a version
   * @param modified When the version was published
   * @param artifacts Where the file is
   * @returns The file as a resource
   */
  static stored(file: MavenFile, modified: Date, artifacts: StreamedArtifactStorage): MavenResource {
    return new MavenResource(file.size, MavenResource.#typeOf(file.name), modified, file, range =>
      range ? artifacts.createRangeReadStream(file.storageKey, range) : artifacts.createReadStream(file.storageKey),
    );
  }

  /**
   * @param text A text the registry writes
   * @param type Its media type
   * @param modified When it changed last
   * @returns The text as a resource
   */
  static text(text: string, type: string, modified: Date): MavenResource {
    const content = Buffer.from(text);

    return new MavenResource(content.length, type, modified, ContentMeter.digestsOf(content), ({ start, end } = { start: 0, end: content.length }) =>
      Readable.from([content.subarray(start, end + 1)]),
    );
  }

  static #typeOf(name: string): string {
    return MavenResource.#TYPES[name.slice(name.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
  }

  /**
   * @param algorithm The algorithm
   * @returns The checksum file of this resource
   */
  checksum(algorithm: keyof ContentDigests): MavenResource {
    return MavenResource.text(this.digests[algorithm], 'text/plain', this.modified);
  }
}
