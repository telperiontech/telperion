import { relativeLuminance } from './relative-luminance';

/**
 * The WCAG 2 contrast ratio of two colours, from `1` (the same luminance) to `21` (black and white)
 *
 * The order of the colours does not matter. Compare it with the thresholds of {@link WCAG_CONTRAST}, e.g. text on a
 * brand colour needs `WCAG_CONTRAST.AA` (4.5) for level AA.
 *
 * #### Example
 * ```typescript
 * import { contrastRatio, WCAG_CONTRAST } from "@telperion/js-utils/color";
 *
 * contrastRatio('#000000', '#ffffff'); // 21
 * contrastRatio('#0f766e', '#fff'); // ≈ 5.47
 * contrastRatio('#0f766e', '#fff') >= WCAG_CONTRAST.AA; // true
 * ```
 *
 * @param first - A colour, `#rgb` or `#rrggbb`
 * @param second - The other colour, `#rgb` or `#rrggbb`
 * @returns The contrast ratio, `1`–`21` (the `x` of `x:1`)
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 * @see https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
 */
export function contrastRatio(first: string, second: string): number {
  const [lighter = 0, darker = 0] = [first, second].map(relativeLuminance).sort((a, b) => b - a);

  return (lighter + 0.05) / (darker + 0.05);
}
