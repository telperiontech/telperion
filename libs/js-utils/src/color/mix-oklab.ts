import { hexToRgb, type Rgb } from './hex-to-rgb';
import { rgbToHex } from './rgb-to-hex';

/** A colour in OKLab: lightness, then the green–red and blue–yellow axes */
type Oklab = readonly [lightness: number, a: number, b: number];

/**
 * Two colours mixed in OKLab, as CSS `color-mix(in oklab, first <weight>, second)` computes them
 *
 * `weight` is the share of `first`, from `0` (only `second`) to `1` (only `first`): `0.3` is
 * `color-mix(in oklab, first 30%, second)`. The mix is clipped to sRGB and rounded to 8 bits a channel, as a
 * browser shows it, so a palette built in code (a theme's shades, the colour a test checks the contrast of)
 * matches the one CSS mixes.
 *
 * #### Example
 * ```typescript
 * import { mixOklab } from "@telperion/js-utils/color";
 *
 * mixOklab('#1f5aa6', '#ffffff', 0.6); // '#789bcc': color-mix(in oklab, #1f5aa6 60%, white)
 * mixOklab('#ff0000', '#0000ff', 0.5); // '#8c53a2'
 * ```
 *
 * @param first - A colour, `#rgb` or `#rrggbb`
 * @param second - The other colour, `#rgb` or `#rrggbb`
 * @param weight - The share of `first`, `0`–`1` (clamped)
 * @returns The mix as `#rrggbb`
 * @throws RangeError for anything but `#rgb` or `#rrggbb`
 * @see https://www.w3.org/TR/css-color-5/#color-mix
 */
export function mixOklab(first: string, second: string, weight: number): string {
  const share = Math.min(1, Math.max(0, weight));
  const [from, to] = [first, second].map(color => toOklab(hexToRgb(color)));
  const mixed = from.map((channel, index) => channel * share + (to[index] ?? 0) * (1 - share)) as unknown as Oklab;

  return rgbToHex(toRgb(mixed));
}

function linear(channel: number): number {
  const value = channel / 255;

  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function gamma(channel: number): number {
  const value = Math.min(1, Math.max(0, channel));

  return 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
}

/** sRGB (0–255) to OKLab, by Björn Ottosson's matrices */
function toOklab(rgb: Rgb): Oklab {
  const [r = 0, g = 0, b = 0] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab to sRGB (0–255), clipped */
function toRgb([lightness, a, b]: Oklab): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(gamma) as unknown as Rgb;
}
