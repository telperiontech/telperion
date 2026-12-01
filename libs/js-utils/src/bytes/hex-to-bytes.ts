/**
 * `Uint8Array.fromHex` (ES2026), where the engine has it
 */
type NativeFromHex = { fromHex?: (input: string) => Uint8Array };

/**
 * A whole hex string: an even number of hex digits and nothing else
 */
const HEX = /^(?:[\da-f]{2})*$/i;

/**
 * Decodes hexadecimal text, upper or lower case, into bytes
 *
 * Uses the native `Uint8Array.fromHex` when the engine has it.
 *
 * #### Example
 * ```typescript
 * import { hexToBytes } from "@telperion/js-utils/bytes";
 *
 * hexToBytes('000fff'); // Uint8Array [0, 15, 255]
 * hexToBytes('DEADBEEF'); // Uint8Array [222, 173, 190, 239]
 * hexToBytes('abc'); // throws: odd length
 * ```
 *
 * @param input - Hex text with an even number of digits and no prefix or separators
 * @returns The decoded bytes
 * @throws `SyntaxError` when the input has an odd length or a character that is not a hex digit
 */
export function hexToBytes(input: string): Uint8Array {
  const { fromHex } = Uint8Array as NativeFromHex;

  if (fromHex) {
    return fromHex(input);
  }

  if (!HEX.test(input)) {
    throw new SyntaxError('Invalid hex string: expected an even number of hex digits');
  }

  return Uint8Array.from(input.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}
