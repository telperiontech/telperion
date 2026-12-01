/**
 * `Uint8Array.prototype.toBase64` (ES2026), where the engine has it
 */
type NativeToBase64 = { toBase64?: () => string };

/**
 * How many bytes go into one `String.fromCharCode` call: few enough to stay under the engines' argument limits
 */
const CHUNK_SIZE = 0x8000;

/**
 * Encodes bytes as standard, padded base64 (RFC 4648 §4)
 *
 * Uses the native `Uint8Array.prototype.toBase64` when the engine has it, else `btoa`.
 * For URL-safe output, use {@link bytesToBase64Url}.
 *
 * #### Example
 * ```typescript
 * import { bytesToBase64 } from "@telperion/js-utils/bytes";
 *
 * bytesToBase64(new TextEncoder().encode('foobar')); // 'Zm9vYmFy'
 * bytesToBase64(new Uint8Array([251, 255])); // '+/8='
 * ```
 *
 * @param bytes - Bytes to encode
 * @returns The base64 text
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const { toBase64 } = bytes as NativeToBase64;

  return toBase64
    ? toBase64.call(bytes)
    : btoa(
        Array.from({ length: Math.ceil(bytes.length / CHUNK_SIZE) }, (_, index) =>
          String.fromCharCode(...bytes.subarray(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE)),
        ).join(''),
      );
}
