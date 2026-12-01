/**
 * `Uint8Array.fromBase64` (ES2026), where the engine has it
 */
type NativeFromBase64 = { fromBase64?: (input: string) => Uint8Array };

/**
 * Decodes standard base64 (RFC 4648 §4), padded or not, into bytes
 *
 * Uses the native `Uint8Array.fromBase64` when the engine has it, else `atob`. Both skip ASCII whitespace.
 * For URL-safe input (`-` and `_`), use {@link base64UrlToBytes}.
 *
 * #### Example
 * ```typescript
 * import { base64ToBytes } from "@telperion/js-utils/bytes";
 *
 * base64ToBytes('Zm9vYmFy'); // Uint8Array [102, 111, 111, 98, 97, 114]
 * base64ToBytes('Zm8='); // Uint8Array [102, 111]
 * base64ToBytes('Zm8'); // Uint8Array [102, 111]
 * ```
 *
 * @param input - Base64 text
 * @returns The decoded bytes
 * @throws When the input is not valid base64
 */
export function base64ToBytes(input: string): Uint8Array {
  const { fromBase64 } = Uint8Array as NativeFromBase64;

  return fromBase64 ? fromBase64(input) : Uint8Array.from(atob(input), (char) => char.charCodeAt(0));
}
