/**
 * Thrown by {@link collectBytes} when a source holds more bytes than its limit
 */
export class ByteLimitError extends Error {
  /**
   * @param limit The most bytes that were allowed
   */
  constructor(readonly limit: number) {
    super(`The content is larger than ${limit} bytes`);
    this.name = 'ByteLimitError';
  }
}

/**
 * Options of {@link collectBytes}
 */
export interface CollectBytesOptions {
  /**
   * The most bytes to read. Required, so that nobody can fill the memory by sending more.
   */
  limit: number;
}

/**
 * Reads a source of byte chunks into one byte array, up to a limit
 *
 * Takes anything that can be iterated for `Uint8Array` chunks: a Node.js request or file stream, or the `body` of a
 * web `Request` or `Response` where web streams are async iterable. Stops at the first chunk that goes over the limit
 * and keeps none of it; leaving the iteration releases the source, which ends a Node.js stream or cancels a web one.
 *
 * #### Example
 * ```typescript
 * import { ByteLimitError, collectBytes } from "@telperion/js-utils/bytes";
 * import { catchInstance } from "@telperion/js-utils/error";
 *
 * const bytes = await collectBytes(request.body ?? [], { limit: 1_048_576 });
 *
 * // An answer of your own for a body that is too large
 * const body = await collectBytes(request, { limit: 1_048_576 }).catch(catchInstance(ByteLimitError, () => null));
 * ```
 *
 * @param source - The chunks, in order
 * @param options - The most bytes to read
 * @returns The bytes of all chunks, in an array of their own
 * @throws {ByteLimitError} When the source holds more than `limit` bytes
 */
export async function collectBytes(source: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, { limit }: CollectBytesOptions): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let length = 0;

  for await (const chunk of source) {
    length += chunk.length;

    if (length > limit) {
      throw new ByteLimitError(limit);
    }

    chunks.push(chunk);
  }

  const bytes = new Uint8Array(length);

  chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.length), 0);

  return bytes;
}
