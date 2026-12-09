/**
 * A colour as its red, green and blue channels, each `0`–`255`
 */
export type Rgb = readonly [red: number, green: number, blue: number];

/**
 * `#rgb` or `#rrggbb`, in any case
 */
const HEX = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i;

/**
 * The red, green and blue channels of a hex colour
 *
 * Reads `#rrggbb` and the short form `#rgb` (each digit doubled, as in CSS), in any case.
 *
 * #### Example
 * ```typescript
 * import { hexToRgb } from "@telperion/js-utils/color";
 *
 * hexToRgb('#0f766e'); // [15, 118, 110]
 * hexToRgb('#FFF'); // [255, 255, 255]
 * ```
 *
 * @param color - The colour, `#rgb` or `#rrggbb`
 * @returns The channels, each `0`–`255`
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function hexToRgb(color: string): Rgb {
  const [, digits] = HEX.exec(color) ?? notHex(color);
  const long = digits.replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3');

  return [0, 2, 4].map(start => Number.parseInt(long.slice(start, start + 2), 16)) as unknown as Rgb;
}

function notHex(color: string): never {
  throw new RangeError(`Not a #rgb or #rrggbb colour: ${JSON.stringify(color)}`);
}
