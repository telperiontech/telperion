import { fromOklab, type Oklab, toOklab } from './oklab';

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
  const [from, to] = [first, second].map(toOklab);
  const mixed = from.map((channel, index) => channel * share + (to[index] ?? 0) * (1 - share)) as unknown as Oklab;

  return fromOklab(mixed);
}
