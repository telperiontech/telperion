import { hexToRgb } from './hex-to-rgb';

/**
 * Weights of the red, green and blue channels in the relative luminance (sRGB, ITU-R BT.709)
 */
const WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

/**
 * The relative luminance of a colour, as WCAG 2 defines it: `0` for black, `1` for white
 *
 * Each sRGB channel is linearized and the channels are weighted by how bright they look. It is what
 * {@link contrastRatio} compares.
 *
 * #### Example
 * ```typescript
 * import { relativeLuminance } from "@telperion/js-utils/color";
 *
 * relativeLuminance('#ffffff'); // 1
 * relativeLuminance('#000'); // 0
 * relativeLuminance('#0f766e'); // ≈ 0.142
 * ```
 *
 * @param color - The colour, `#rgb` or `#rrggbb`
 * @returns The relative luminance, `0`–`1`
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 * @see https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
 */
export function relativeLuminance(color: string): number {
  return hexToRgb(color)
    .map(channel => channel / 255)
    .map(channel => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((luminance, channel, index) => luminance + channel * WEIGHTS[index as 0 | 1 | 2], 0);
}
