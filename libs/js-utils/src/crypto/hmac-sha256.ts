import { toArrayBuffer } from '@telperion/js-utils/bytes/to-array-buffer';
import { getSubtle } from '@telperion/js-utils/crypto/get-subtle';

/**
 * Input {@link hmacSha256} signs: text is UTF-8 encoded
 */
export type HmacInput = string | Uint8Array;

/**
 * Computes the HMAC-SHA256 (RFC 2104) of data with Web Crypto
 *
 * Strings are UTF-8 encoded. Pass the data as a list of parts to sign their concatenation without building it
 * yourself, e.g. a timestamp prefix and a raw request body. Runs wherever {@link getSubtle} finds Web Crypto.
 *
 * #### Example
 * ```typescript
 * import { bytesEqual, bytesToHex, hexToBytes } from "@telperion/js-utils/bytes";
 * import { hmacSha256 } from "@telperion/js-utils/crypto";
 *
 * bytesToHex(await hmacSha256('key', 'message'));
 *
 * // Paddle webhook: `Paddle-Signature: ts=<ts>;h1=<hex>`, h1 = HMAC-SHA256(secret, `${ts}:${rawBody}`)
 * const valid = bytesEqual(hexToBytes(h1), await hmacSha256(secret, [`${ts}:`, rawBody]));
 * ```
 *
 * @param key - Secret key
 * @param data - Data to sign, or parts of it to sign in order
 * @returns The 32-byte MAC
 * @throws When Web Crypto is not available (see {@link getSubtle})
 */
export async function hmacSha256(key: HmacInput, data: HmacInput | readonly HmacInput[]): Promise<Uint8Array> {
  const subtle = getSubtle();
  const blobPart = (part: HmacInput) => (typeof part === 'string' ? part : toArrayBuffer(part));
  const cryptoKey = await subtle.importKey(
    'raw',
    await new Blob([blobPart(key)]).arrayBuffer(),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const message = await new Blob([data].flat().map(blobPart)).arrayBuffer();

  return new Uint8Array(await subtle.sign('HMAC', cryptoKey, message));
}
