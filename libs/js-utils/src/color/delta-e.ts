import { type ColorVision, seenLinearRgb } from './color-vision';
import { linearToOklab } from './oklab';

/**
 * How far apart two colours look: their distance in OKLab, ×100, for a reader with the given colour vision
 *
 * `0` is the same colour and `100` about black to white. As a rule for chart colours, neighbours need at least
 * `15` for normal vision and `8` for colour-blind readers (`protan`, `deutan`). For a deficiency, both colours are
 * first simulated (Machado et al. 2009, severity 1), without rounding.
 *
 * #### Example
 * ```typescript
 * import { deltaE } from "@telperion/js-utils/color";
 *
 * deltaE('#000000', '#ffffff'); // 100
 * deltaE('#d9302f', '#008a17'); // well apart for most readers…
 * deltaE('#d9302f', '#008a17', 'deutan'); // …much closer without green cones
 * ```
 *
 * @param first - A colour, `#rgb` or `#rrggbb`
 * @param second - The other colour, `#rgb` or `#rrggbb`
 * @param vision - How the reader sees colour. Default `normal`
 * @returns The distance, OKLab ΔE ×100
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function deltaE(first: string, second: string, vision: ColorVision = 'normal'): number {
  const [from, to] = [first, second].map(color => linearToOklab(seenLinearRgb(color, vision)));

  return 100 * Math.hypot(...from.map((channel, index) => channel - (to[index] ?? 0)));
}
