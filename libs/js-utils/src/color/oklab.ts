import { hexToRgb, type Rgb } from './hex-to-rgb';
import { rgbToHex } from './rgb-to-hex';

/** A colour in OKLab: lightness (`0`–`1`), then the green–red and blue–yellow axes */
export type Oklab = readonly [lightness: number, a: number, b: number];

/** A colour in OKLCH: lightness (`0`–`1`), chroma (`0` is grey) and hue in degrees (`0`–`360`) */
export type Oklch = readonly [lightness: number, chroma: number, hue: number];

/** A colour as linear-light sRGB channels, each `0`–`1` */
export type LinearRgb = readonly [red: number, green: number, blue: number];

/**
 * A hex colour in OKLab, by Björn Ottosson's matrices
 *
 * OKLab is perceptually uniform: equal distances look like equal differences, so the distance of two colours
 * ({@link deltaE}) says how easily they are told apart.
 *
 * #### Example
 * ```typescript
 * import { toOklab } from "@telperion/js-utils/color";
 *
 * toOklab('#ffffff'); // ≈ [1, 0, 0]
 * toOklab('#257de0'); // ≈ [0.592, -0.044, -0.165]
 * ```
 *
 * @param color - A colour, `#rgb` or `#rrggbb`
 * @returns The colour in OKLab
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 * @see https://bottosson.github.io/posts/oklab/
 */
export function toOklab(color: string): Oklab {
  return linearToOklab(toLinearRgb(color));
}

/**
 * A hex colour in OKLCH: the lightness, chroma and hue of {@link toOklab}
 *
 * #### Example
 * ```typescript
 * import { toOklch } from "@telperion/js-utils/color";
 *
 * toOklch('#808080'); // ≈ [0.6, 0, …]: grey has no chroma
 * toOklch('#257de0')[1]; // ≈ 0.171
 * ```
 *
 * @param color - A colour, `#rgb` or `#rrggbb`
 * @returns The colour in OKLCH
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function toOklch(color: string): Oklch {
  const [lightness, a, b] = toOklab(color);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;

  return [lightness, Math.hypot(a, b), (hue + 360) % 360];
}

/**
 * An OKLab colour as hex, clipped to sRGB and rounded to 8 bits a channel, as a browser shows it
 *
 * #### Example
 * ```typescript
 * import { fromOklab, toOklab } from "@telperion/js-utils/color";
 *
 * fromOklab(toOklab('#257de0')); // '#257de0'
 * ```
 *
 * @param oklab - The colour in OKLab
 * @returns The colour as `#rrggbb`
 */
export function fromOklab(oklab: Oklab): string {
  return fromLinearRgb(oklabToLinear(oklab));
}

/**
 * The linear-light sRGB channels of a hex colour, each `0`–`1`: the space colour-vision matrices and OKLab work in
 *
 * @param color - A colour, `#rgb` or `#rrggbb`
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 */
export function toLinearRgb(color: string): LinearRgb {
  return hexToRgb(color).map(linear) as unknown as LinearRgb;
}

/**
 * Linear-light sRGB channels as hex, clipped to `0`–`1` and rounded to 8 bits a channel
 *
 * @param channels - The linear channels
 * @returns The colour as `#rrggbb`
 */
export function fromLinearRgb(channels: LinearRgb): string {
  return rgbToHex(channels.map(gamma) as unknown as Rgb);
}

/**
 * Linear-light sRGB in OKLab, without rounding: for distances between colours that were computed, not written
 *
 * @param channels - The linear channels
 */
export function linearToOklab([r, g, b]: LinearRgb): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([lightness, a, b]: Oklab): LinearRgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linear(channel: number): number {
  const value = channel / 255;

  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function gamma(channel: number): number {
  const value = Math.min(1, Math.max(0, channel));

  return 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
}
