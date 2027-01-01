import { Readable } from 'node:stream';

import { ByteLimitError } from '@telperion/js-utils/bytes/collect-bytes';
import type { Request } from 'express';

import type { StreamedArtifactStorage } from './artifact-storage';
import { type ContentDigests, ContentMeter } from './content-digests';

/**
 * What a registry's client uploads as the body of a request.
 *
 * Internal to this package: not exported.
 */
export class RegistryUpload {
  /**
   * The body, up to a limit. Going over it leaves the connection open, so that the client can still be answered.
   *
   * @param request The request
   * @param limit The most bytes it may have
   * @returns Its chunks; fails with a `ByteLimitError` as soon as there are more, or the request says so
   */
  static async *body(request: Request, limit: number): AsyncGenerator<Buffer, void, undefined> {
    const meter = { size: 0 };

    if (Number(request.get('content-length') ?? 0) > limit) {
      throw new ByteLimitError(limit);
    }

    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      meter.size += chunk.length;

      if (meter.size > limit) {
        throw new ByteLimitError(limit);
      }
      yield chunk;
    }
  }

  /**
   * Stores the body as it arrives, never the whole of it in memory
   *
   * @param storage Where to
   * @param key The key of the file
   * @param body The body, as {@link RegistryUpload.body} gives it
   * @returns Its size and digests
   */
  static async store(storage: StreamedArtifactStorage, key: string, body: AsyncIterable<Buffer>): Promise<ContentDigests & { size: number }> {
    const meter = new ContentMeter();
    const failures: unknown[] = [];

    async function* measured() {
      try {
        for await (const chunk of body) {
          meter.add(chunk);
          yield chunk;
        }
      } catch (error) {
        failures.push(error);

        throw error;
      }
    }

    // The body's own error, however the storage wraps it
    await storage.putStream(key, Readable.from(measured(), { objectMode: false })).catch((error: unknown) => Promise.reject(failures[0] ?? error));

    return { size: meter.size, ...meter.digests() };
  }
}
