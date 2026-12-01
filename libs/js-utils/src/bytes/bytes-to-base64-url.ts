import { bytesToBase64 } from '@telperion/js-utils/bytes/bytes-to-base64';

/**
 * What each character of standard base64 that base64url does not use becomes
 */
const URL_SAFE: Readonly<Record<string, string>> = { '+': '-', '/': '_', '=': '' };

/**
 * Encodes bytes as base64url (RFC 4648 §5) without padding
 *
 * The form JWTs, WebAuthn and most URL and header values use.
 *
 * #### Example
 * ```typescript
 * import { bytesToBase64Url } from "@telperion/js-utils/bytes";
 *
 * bytesToBase64Url(new Uint8Array([251, 255])); // '-_8'
 * bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32))); // 43 URL-safe characters
 * ```
 *
 * @param bytes - Bytes to encode
 * @returns The base64url text, without `=` padding
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/[+/=]/g, (char) => URL_SAFE[char] ?? char);
}
