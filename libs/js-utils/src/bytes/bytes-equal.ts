/**
 * Compares two byte arrays in constant time
 *
 * Every byte is looked at whatever the content, so the time taken does not reveal where the arrays first differ.
 * Use it to check signatures, MACs and tokens.
 *
 * The length is not treated as secret: arrays of different lengths return `false` at once. Compare values
 * whose length is public or fixed, e.g. a received digest against a computed one.
 *
 * #### Example
 * ```typescript
 * import { bytesEqual, hexToBytes } from "@telperion/js-utils/bytes";
 * import { hmacSha256 } from "@telperion/js-utils/crypto";
 *
 * const valid = bytesEqual(hexToBytes(signature), await hmacSha256(secret, body));
 * ```
 *
 * @param a - First byte array
 * @param b - Second byte array
 * @returns `true` when both have the same length and the same bytes
 */
export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.reduce((diff, byte, index) => diff | (byte ^ (b[index] as number)), 0) === 0;
}
