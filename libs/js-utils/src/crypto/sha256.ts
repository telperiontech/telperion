/**
 * #### SHA-256
 *
 * Incremental SHA-256 (FIPS 180-4) in plain TypeScript: feed the content chunk by chunk, then read the digest
 *
 * Web Crypto's `digest` needs the whole content in one buffer, so the hash of a large file costs its size in memory.
 * This hasher keeps a 64-byte block and eight words whatever the size, and runs wherever JavaScript does: no Web
 * Crypto, no secure context, no WASM. Chunks may be split anywhere, and contents over 4 GiB are hashed correctly.
 *
 * For bytes that are already in memory, `getSubtle().digest('SHA-256', bytes)` is faster.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bytesToHex } from "@telperion/js-utils/bytes";
 * import { Sha256 } from "@telperion/js-utils/crypto";
 *
 * // A file of any size, read in slices
 * const hex = bytesToHex(await Sha256.of(file));
 *
 * // A byte stream, or any (async) iterable of chunks
 * const digest = await Sha256.of(response.body);
 *
 * // By hand
 * const hasher = new Sha256();
 *
 * hasher.update(header).update(body);
 * hasher.digest(); // 32 bytes
 * ```
 * * * *
 */
export class Sha256 {
  /** Block size of SHA-256 in bytes */
  static readonly #BLOCK = 64;

  /** Initial hash value: the first 32 bits of the fractional parts of the square roots of the first 8 primes */
  static readonly #INITIAL = Int32Array.of(
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  );

  /** Round constants: the first 32 bits of the fractional parts of the cube roots of the first 64 primes */
  static readonly #K = Int32Array.of(
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  );

  /** Hash state: the eight working words `H0`..`H7` */
  readonly #state = Int32Array.from(Sha256.#INITIAL);

  /** Message schedule, kept to avoid an allocation per block */
  readonly #words = new Int32Array(64);

  /** Bytes after the last full block, waiting for the rest of their block */
  readonly #block = new Uint8Array(Sha256.#BLOCK);

  /** Number of waiting bytes in the block */
  #buffered = 0;

  /** Number of bytes fed so far */
  #length = 0;

  /**
   * Feeds the next bytes of the content
   *
   * Full blocks are hashed straight from `bytes`; it is not kept, so the caller may reuse its buffer afterwards.
   *
   * @param bytes - Next chunk, of any length
   * @returns This hasher, to chain calls
   */
  update(bytes: Uint8Array): this {
    const head = Math.min((Sha256.#BLOCK - this.#buffered) % Sha256.#BLOCK, bytes.length);
    const filled = this.#buffered + head;
    const blocks = Math.floor((bytes.length - head) / Sha256.#BLOCK);
    const rest = bytes.subarray(head + blocks * Sha256.#BLOCK);

    // The waiting bytes are completed first (one block when they fill up, none otherwise), then the full blocks
    this.#block.set(bytes.subarray(0, head), this.#buffered);
    this.#compress(this.#block, 0, Math.floor(filled / Sha256.#BLOCK));
    this.#compress(bytes, head, blocks);
    this.#block.set(rest, filled % Sha256.#BLOCK);
    this.#buffered = (filled % Sha256.#BLOCK) + rest.length;
    this.#length += bytes.length;

    return this;
  }

  /**
   * Returns the SHA-256 of the bytes fed so far
   *
   * The hasher itself is left as it is: more bytes may follow, and a later call gives the digest of the longer
   * content.
   *
   * @returns The 32-byte digest
   */
  digest(): Uint8Array {
    const padding = new Uint8Array(Sha256.#BLOCK * (this.#buffered < Sha256.#BLOCK - 8 ? 1 : 2) - this.#buffered);
    const lengthView = new DataView(padding.buffer, padding.length - 8);
    const digest = new Uint8Array(32);
    const digestView = new DataView(digest.buffer);
    const closed = new Sha256();

    padding[0] = 0x80;
    // The length in bits as a 64-bit number: the high word counts units of 2^32 bits, i.e. 2^29 bytes
    lengthView.setUint32(0, Math.floor(this.#length / 2 ** 29));
    lengthView.setUint32(4, (this.#length % 2 ** 29) * 8);

    closed.#state.set(this.#state);
    closed.#block.set(this.#block);
    closed.#buffered = this.#buffered;
    closed.update(padding).#state.forEach((word, index) => digestView.setInt32(index * 4, word));

    return digest;
  }

  /**
   * Hashes `blocks` 64-byte blocks of `data`, starting at `offset`
   */
  #compress(data: Uint8Array, offset: number, blocks: number): void {
    const K = Sha256.#K;
    const state = this.#state;
    const w = this.#words;
    let h0 = state[0];
    let h1 = state[1];
    let h2 = state[2];
    let h3 = state[3];
    let h4 = state[4];
    let h5 = state[5];
    let h6 = state[6];
    let h7 = state[7];

    for (const end = offset + blocks * Sha256.#BLOCK; offset < end; offset += Sha256.#BLOCK) {
      for (let i = 0, p = offset; i < 16; i++, p += 4) {
        w[i] = (data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3];
      }

      for (let i = 16; i < 64; i++) {
        const x = w[i - 15];
        const y = w[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);

        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t1 = (h + S1 + (g ^ (e & (f ^ g))) + K[i] + w[i]) | 0;
        const t2 = (S0 + ((a & b) | (c & (a | b)))) | 0;

        h = g;
        g = f;
        f = e;
        e = (d + t1) | 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) | 0;
      }

      h0 = (h0 + a) | 0;
      h1 = (h1 + b) | 0;
      h2 = (h2 + c) | 0;
      h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0;
      h5 = (h5 + f) | 0;
      h6 = (h6 + g) | 0;
      h7 = (h7 + h) | 0;
    }

    state[0] = h0;
    state[1] = h1;
    state[2] = h2;
    state[3] = h3;
    state[4] = h4;
    state[5] = h5;
    state[6] = h6;
    state[7] = h7;
  }

  /**
   * Computes the SHA-256 of a content of any size in constant memory
   *
   * A `Blob` (or `File`) is read in slices of {@link Sha256.SLICE} bytes, a `ReadableStream` through its reader, and
   * an iterable or async iterable chunk by chunk; only one chunk is held at a time. Encode the result with
   * `bytesToHex` from `@telperion/js-utils/bytes`.
   *
   * @param content - Content to hash
   * @returns The 32-byte digest
   * @throws What reading the content throws, e.g. a stream error or a file that is no longer readable
   */
  static async of(content: Sha256.Content): Promise<Uint8Array> {
    const hasher = new Sha256();

    for await (const chunk of Sha256.#chunks(content)) hasher.update(chunk);

    return hasher.digest();
  }

  /**
   * Slice size {@link Sha256.of} reads a `Blob` with: 4 MiB
   */
  static readonly SLICE = 4 * 1024 * 1024;

  /**
   * Turns every accepted content into one form, a sequence of chunks
   *
   * The kind is told apart by shape (`arrayBuffer` for a `Blob`, `getReader` for a stream), which also holds for
   * objects of another realm. A stream is read through its reader, because not every browser iterates a
   * `ReadableStream`.
   */
  static #chunks(content: Sha256.Content): AsyncIterable<Uint8Array> | Iterable<Uint8Array> {
    return 'arrayBuffer' in content
      ? Sha256.#slices(content)
      : 'getReader' in content
      ? Sha256.#reads(content)
      : content;
  }

  static async *#slices(blob: Blob): AsyncGenerator<Uint8Array, void, undefined> {
    for (let start = 0; start < blob.size; start += Sha256.SLICE) {
      yield new Uint8Array(await blob.slice(start, start + Sha256.SLICE).arrayBuffer());
    }
  }

  static async *#reads(stream: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array, void, undefined> {
    const reader = stream.getReader();

    try {
      for (let read = await reader.read(); !read.done; read = await reader.read()) yield read.value;
    } finally {
      reader.releaseLock();
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the content type belongs to Sha256
export namespace Sha256 {
  /**
   * Content {@link Sha256.of} hashes: a `Blob` or `File`, a byte stream, or an iterable or async iterable of chunks
   */
  export type Content = Blob | ReadableStream<Uint8Array> | AsyncIterable<Uint8Array> | Iterable<Uint8Array>;
}
