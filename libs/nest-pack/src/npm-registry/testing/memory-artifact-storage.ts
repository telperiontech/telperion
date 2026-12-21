import { Readable } from 'node:stream';

import type { ArtifactStorage } from '../artifact-storage';

/**
 * #### Memory Artifact Storage
 *
 * An {@link ArtifactStorage} in memory, for tests and local development: the files are lost when the process ends.
 * `files` shows what is stored.
 */
export class MemoryArtifactStorage implements ArtifactStorage {
  /** The stored files by key */
  readonly files = new Map<string, Buffer>();

  put(key: string, data: Buffer): Promise<void> {
    return Promise.resolve(void this.files.set(key, Buffer.from(data)));
  }

  createReadStream(key: string): Readable {
    return Readable.from([this.files.get(key) ?? Buffer.alloc(0)]);
  }

  exists(key: string): Promise<boolean> {
    return Promise.resolve(this.files.has(key));
  }

  delete(key: string): Promise<void> {
    return Promise.resolve(void this.files.delete(key));
  }

  /** Always resolves: memory is writable */
  checkWritable(): Promise<void> {
    return Promise.resolve();
  }
}
