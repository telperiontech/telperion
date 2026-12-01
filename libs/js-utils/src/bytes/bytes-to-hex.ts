/**
 * `Uint8Array.prototype.toHex` (ES2026), where the engine has it
 */
type NativeToHex = { toHex?: () => string };

/**
 * Encodes bytes as lowercase hexadecimal, two characters per byte
 *
 * Uses the native `Uint8Array.prototype.toHex` when the engine has it.
 *
 * #### Example
 * ```typescript
 * import { bytesToHex } from "@telperion/js-utils/bytes";
 *
 * bytesToHex(new Uint8Array([0, 15, 255])); // '000fff'
 * bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', data))); // 64 hex characters
 * ```
 *
 * @param bytes - Bytes to encode
 * @returns The hex text
 */
export function bytesToHex(bytes: Uint8Array): string {
  const { toHex } = bytes as NativeToHex;

  return toHex ? toHex.call(bytes) : Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
