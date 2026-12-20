import { randomBytes } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { access, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import type { Readable } from 'node:stream';

import type { ArtifactStorage } from './artifact-storage';

/**
 * #### Filesystem Artifact Storage
 *
 * Keeps a registry's files under a folder, e.g. a persistent volume mounted at `/data/registry`. A file is written next
 * to its place and renamed into it, so readers never see a partly written file. Keys that could leave the folder
 * (`..`, absolute paths, backslashes, `:`) are refused.
 *
 * * * *
 * Example:
 * ```typescript
 * import { FilesystemArtifactStorage } from '@telperion/nest-pack/npm-registry';
 *
 * const storage = new FilesystemArtifactStorage('/data/registry');
 * await storage.checkWritable(); // e.g. in a health check
 * ```
 * * * *
 */
export class FilesystemArtifactStorage implements ArtifactStorage {
  /** Characters a key may not hold: they could leave the root on some platform */
  static readonly #UNSAFE = /[\\:\0]/;

  /**
   * @param root The folder the files are kept in; created on first use
   */
  constructor(readonly root: string) {}

  /**
   * Whether the error says the file does not exist
   */
  static #missing(error: unknown): boolean {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
  }

  async put(key: string, data: Buffer): Promise<void> {
    const target = this.#path(key);
    const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;

    await mkdir(dirname(target), { recursive: true });
    // A rename within one folder is atomic
    await writeFile(temporary, data, { flag: 'wx' })
      .then(() => rename(temporary, target))
      .catch((error: unknown) => rm(temporary, { force: true }).then(() => Promise.reject(error)));
  }

  createReadStream(key: string): Readable {
    return createReadStream(this.#path(key));
  }

  exists(key: string): Promise<boolean> {
    return stat(this.#path(key)).then(
      stats => stats.isFile(),
      (error: unknown) => (FilesystemArtifactStorage.#missing(error) ? false : Promise.reject(error)),
    );
  }

  delete(key: string): Promise<void> {
    return rm(this.#path(key), { force: true });
  }

  /**
   * Resolves when new files can be stored, e.g. for a health check: creates the root (as `put` would) and checks write
   * permission on it, without writing a probe file. Catches a missing or read-only volume and a root of another user.
   */
  async checkWritable(): Promise<void> {
    await mkdir(this.root, { recursive: true });
    await access(this.root, constants.W_OK);
  }

  /**
   * The path of a key under the root; throws for a key that could leave it
   */
  #path(key: string): string {
    const segments = key.split('/');
    const unsafe = !key || isAbsolute(key) || FilesystemArtifactStorage.#UNSAFE.test(key) || segments.some(segment => ['', '.', '..'].includes(segment));

    if (unsafe) {
      throw new Error(`Invalid artifact key '${key}'`);
    }

    return join(this.root, ...segments);
  }
}
