import { base64ToBytes } from '@telperion/js-utils/bytes/base64-to-bytes';

/**
 * Decodes base64url (RFC 4648 §5) or standard base64, padded or not, into bytes
 *
 * Accepts both alphabets, so it decodes what a JWT, a WebAuthn payload or a plain `btoa` produced.
 *
 * #### Example
 * ```typescript
 * import { base64UrlToBytes } from "@telperion/js-utils/bytes";
 *
 * base64UrlToBytes('-_8'); // Uint8Array [251, 255]
 * base64UrlToBytes('+/8='); // Uint8Array [251, 255]
 * ```
 *
 * @param input - Base64url or base64 text
 * @returns The decoded bytes
 * @throws When the input is not valid base64
 */
export function base64UrlToBytes(input: string): Uint8Array {
  return base64ToBytes(input.replaceAll('-', '+').replaceAll('_', '/'));
}
