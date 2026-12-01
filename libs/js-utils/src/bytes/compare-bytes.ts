/**
 * Compares two byte arrays in lexicographic order
 *
 * The first differing byte decides; when one array is a prefix of the other, the shorter one comes first.
 * Fits `Array.prototype.sort`. Not constant time: use {@link bytesEqual} for secrets.
 *
 * #### Example
 * ```typescript
 * import { compareBytes } from "@telperion/js-utils/bytes";
 *
 * compareBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3])); // negative
 * compareBytes(new Uint8Array([1, 2]), new Uint8Array([1])); // positive
 * keys.sort(compareBytes);
 * ```
 *
 * @param a - First byte array
 * @param b - Second byte array
 * @returns A negative number when `a` comes first, a positive number when `b` comes first, `0` when they are equal
 */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const index = a.subarray(0, b.length).findIndex((byte, i) => byte !== b[i]);

  return index === -1 ? a.length - b.length : (a[index] as number) - (b[index] as number);
}
