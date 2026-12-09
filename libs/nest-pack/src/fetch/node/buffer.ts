/** The encodings {@link Buffer.toString} of the stand-in reads bytes as */
export type BufferEncoding = 'utf8' | 'utf-8' | 'hex' | 'base64' | 'base64url';

/**
 * The global `Buffer` on fetch runtimes without Node built-ins, provided by a bundler (see
 * {@link FetchBundling.nodeGlobals}). Nest's `ValidationPipe` lists it among the types it does not validate, a
 * reference that throws without it, and class-transformer compares values with it. Bytes, and `toString` in a few of
 * Node's encodings (for `createHash(…).digest('hex')`), but none of Node's other helpers.
 */
export class Buffer extends Uint8Array {
  /** Each encoding, from the bytes to text */
  static readonly #encoders: Readonly<Record<BufferEncoding, (bytes: Uint8Array) => string>> = {
    utf8: bytes => new TextDecoder().decode(bytes),
    'utf-8': bytes => new TextDecoder().decode(bytes),
    hex: bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''),
    base64: bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')),
    base64url: bytes => Buffer.#encoders.base64(bytes).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'),
  };

  /**
   * The bytes as text
   *
   * @param encoding How to read them, UTF-8 by default as Node's
   * @returns The text
   */
  override toString(encoding: BufferEncoding = 'utf8'): string {
    return Buffer.#encoders[encoding](this);
  }
}
