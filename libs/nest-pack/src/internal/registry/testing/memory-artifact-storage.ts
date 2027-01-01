import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';

import type { ArtifactRange, StreamedArtifactStorage } from '../artifact-storage';

/**
 * #### Memory Artifact Storage
 *
 * A {@link StreamedArtifactStorage} in memory, for tests and local development: the files are lost when the process ends.
 * `files` shows what is stored.
 */
export class MemoryArtifactStorage implements StreamedArtifactStorage {
  /** The stored files by key */
  readonly files = new Map<string, Buffer>();

  put(key: string, data: Buffer): Promise<void> {
    return Promise.resolve(void this.files.set(key, Buffer.from(data)));
  }

  async putStream(key: string, content: Readable): Promise<void> {
    await this.put(key, await buffer(content));
  }

  createReadStream(key: string): Readable {
    return Readable.from([this.files.get(key) ?? Buffer.alloc(0)]);
  }

  createRangeReadStream(key: string, { start, end }: ArtifactRange): Readable {
    return Readable.from([(this.files.get(key) ?? Buffer.alloc(0)).subarray(start, end + 1)]);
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
