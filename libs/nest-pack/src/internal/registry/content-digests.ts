import { createHash, type Hash } from 'node:crypto';

/**
 * The digests of a file, in hex
 */
export interface ContentDigests {
  /** Its MD5 digest */
  md5: string;

  /** Its SHA-1 digest */
  sha1: string;

  /** Its SHA-256 digest */
  sha256: string;

  /** Its SHA-512 digest */
  sha512: string;
}

/**
 * Measures content as it passes by: its size and digests.
 *
 * Internal to this package: not exported.
 */
export class ContentMeter {
  /** The digests that are computed */
  static readonly ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha512'] as const satisfies readonly (keyof ContentDigests)[];

  readonly #hashes: readonly (readonly [keyof ContentDigests, Hash])[] = ContentMeter.ALGORITHMS.map(algorithm => [algorithm, createHash(algorithm)]);
  #size = 0;

  /** The bytes so far */
  get size(): number {
    return this.#size;
  }

  /**
   * @param content Content that is at hand
   * @returns Its digests
   */
  static digestsOf(content: Uint8Array): ContentDigests {
    return new ContentMeter().add(content).digests();
  }

  /**
   * @param chunk The next bytes
   * @returns The meter
   */
  add(chunk: Uint8Array): this {
    this.#size += chunk.length;
    this.#hashes.forEach(([, hash]) => hash.update(chunk));

    return this;
  }

  /**
   * @returns The digests of all bytes; the meter takes no more of them
   */
  digests(): ContentDigests {
    return Object.fromEntries(this.#hashes.map(([algorithm, hash]) => [algorithm, hash.digest('hex')])) as unknown as ContentDigests;
  }
}
