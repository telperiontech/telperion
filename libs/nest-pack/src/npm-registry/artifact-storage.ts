import type { Readable } from 'node:stream';

/**
 * Where a registry keeps the files it serves (npm tarballs), independent of the package format. Keys are relative
 * paths such as `npm/@acme/sdk/sdk-1.2.3.tgz`.
 *
 * `FilesystemArtifactStorage` keeps them on a (persistent) folder; `MemoryArtifactStorage` of
 * `@telperion/nest-pack/npm-registry/testing` in memory. A registry with more than one replica needs storage they share,
 * e.g. an S3-compatible implementation of this interface.
 */
export interface ArtifactStorage {
  /**
   * Stores the file, replacing any existing one. Readers never see a partly written file.
   *
   * @param key The file's key
   * @param data Its content
   */
  put(key: string, data: Buffer): Promise<void>;

  /**
   * Reads a file that exists
   *
   * @param key The file's key
   * @returns Its content
   */
  createReadStream(key: string): Readable;

  /**
   * @param key The file's key
   * @returns Whether the file exists
   */
  exists(key: string): Promise<boolean>;

  /**
   * Removes a file; resolves when it does not exist
   *
   * @param key The file's key
   */
  delete(key: string): Promise<void>;

  /**
   * Resolves when new files can be stored, rejects with the reason when they can't (e.g. a read-only volume, or a
   * bucket without write permission): for a health check. It should be cheap and leave nothing behind.
   */
  checkWritable(): Promise<void>;
}
