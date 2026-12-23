import { fromLinearRgb, type LinearRgb, toLinearRgb } from './oklab';

/**
 * How a reader sees colour: `normal`, or one of the three dichromacies (no red, green or blue cones):
 * `protan` (protanopia), `deutan` (deuteranopia) and `tritan` (tritanopia)
 */
export type ColorVision = 'normal' | 'protan' | 'deutan' | 'tritan';

type Matrix = readonly [LinearRgb, LinearRgb, LinearRgb];

/**
 * The linear-sRGB matrix of each {@link ColorVision}: Machado, Oliveira and Fernandes (2009) at severity 1,
 * and the identity for `normal`
 *
 * @see https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
 */
export const COLOR_VISION_MATRICES: Readonly<Record<ColorVision, Matrix>> = Object.freeze({
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
});

/**
 * A colour as a reader with a colour-vision deficiency sees it, in linear-light sRGB (`0`–`1`, clipped)
 *
 * @param color - A colour, `#rgb` or `#rrggbb`
 * @param vision - How the reader sees colour
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function seenLinearRgb(color: string, vision: ColorVision): LinearRgb {
  const channels = toLinearRgb(color);

  return COLOR_VISION_MATRICES[vision].map(row =>
    Math.min(1, Math.max(0, row.reduce((sum, weight, index) => sum + weight * (channels[index] ?? 0), 0))),
  ) as unknown as LinearRgb;
}

/**
 * A colour as a reader with a colour-vision deficiency sees it (Machado et al. 2009, severity 1)
 *
 * Use it to show what a palette looks like to colour-blind readers; to check that two colours stay apart, use
 * {@link deltaE} with the same `vision`, which skips the rounding to hex.
 *
 * #### Example
 * ```typescript
 * import { simulateColorVision } from "@telperion/js-utils/color";
 *
 * simulateColorVision('#d9302f', 'deutan'); // a dull olive: red and green look alike without green cones
 * simulateColorVision('#d9302f', 'normal'); // '#d9302f'
 * ```
 *
 * @param color - A colour, `#rgb` or `#rrggbb`
 * @param vision - How the reader sees colour
 * @returns The colour they see, `#rrggbb`
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function simulateColorVision(color: string, vision: ColorVision): string {
  return fromLinearRgb(seenLinearRgb(color, vision));
}
