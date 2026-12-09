import { Buffer, type BufferEncoding } from './buffer';
import { Sha256 } from './sha256';

/**
 * `crypto` on fetch runtimes without Node built-ins, see {@link FetchBundling}. `createHash('sha256')` and
 * `timingSafeEqual` work, synchronously as on Node, for `safeEqual` of `@telperion/node-utils/crypto` (the bearer
 * token guard) and the module ids Nest hashes (`digest('hex')`); `createHmac` throws (Nest signs only signed
 * cookies).
 */
const unavailable =
  (name: string) =>
  (): never => {
    throw new Error(`crypto.${name} is not available on this runtime`);
  };

/** What `Hash.update` and `timingSafeEqual` accept: text (as UTF-8) or bytes */
type BinaryLike = string | ArrayBufferView;

/** Text as UTF-8, any view as its bytes */
const bytes = (data: BinaryLike): Uint8Array =>
  typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

/** A SHA-256 hash, fed with `update` and read with `digest`, as Node's `Hash` */
class Hash {
  readonly #chunks: Uint8Array[] = [];

  /** Adds data to the hash, as Node's `update`; returns the same hash */
  update(data: BinaryLike): this {
    this.#chunks.push(bytes(data));

    return this;
  }

  /** The 32-byte digest of everything added */
  digest(): Buffer;
  /** The digest of everything added, as text (Nest reads `hex`) */
  digest(encoding: BufferEncoding): string;
  digest(encoding?: BufferEncoding): Buffer | string {
    const digest = new Buffer(Sha256.digest(new Uint8Array(this.#chunks.flatMap(chunk => [...chunk]))));

    return encoding ? digest.toString(encoding) : digest;
  }
}

/**
 * A hash of the given algorithm; only `sha256` is available
 *
 * @param algorithm `sha256`
 * @returns A hash to `update` and `digest`
 */
export const createHash = (algorithm: string): Hash =>
  ({ sha256: () => new Hash() } as Partial<Record<string, () => Hash>>)[algorithm.toLowerCase()]?.() ?? unavailable(`createHash('${algorithm}')`)();

/** Throws: Nest calls it only for signed cookies */
export const createHmac = unavailable('createHmac');

/**
 * Whether two byte sequences of the same length are equal, comparing every byte whatever the first difference
 *
 * @param a One value
 * @param b The other value
 * @returns Whether they are equal
 * @throws RangeError for different lengths, as Node's
 */
export const timingSafeEqual = (a: ArrayBufferView, b: ArrayBufferView): boolean => {
  const [left, right] = [a, b].map(bytes);

  if (left.length !== right.length) throw new RangeError('Input buffers must have the same byte length');

  return left.reduce((difference, byte, index) => difference | (byte ^ right[index]), 0) === 0;
};
