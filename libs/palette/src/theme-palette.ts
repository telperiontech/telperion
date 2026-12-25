import { contrastRatio } from '@telperion/js-utils/color/contrast-ratio';
import { hexToRgb } from '@telperion/js-utils/color/hex-to-rgb';
import { mixOklab } from '@telperion/js-utils/color/mix-oklab';
import { rgbToHex } from '@telperion/js-utils/color/rgb-to-hex';
import { WCAG_CONTRAST } from '@telperion/js-utils/color/wcag-contrast';

import type { ColorScheme, ContrastPair, ContrastProblem, PaletteConfig, PaletteEnds, PaletteSchemes } from './palette-config';

/**
 * #### Theme Palette
 *
 * The colours the Sass `palette()` and `schemes()` mixins write, computed in TypeScript from the same config:
 * to check in a test that every text colour stays readable on its background, in light and in dark, without
 * a browser. Shades mix in OKLab as the browser's `color-mix(in oklab, …)` does, rounded to 8-bit sRGB.
 *
 * Tokens name colours as the custom properties do, without the prefix:
 *
 * | Token | Colour |
 * | --- | --- |
 * | `black`, `white` | the ends of every scale |
 * | `primary` | a base colour (and `primary-500`) |
 * | `primary-300` | a shade: below 500 mixed with white, above it with black |
 * | `neutral`, `neutral-40` | white (0) to black (1000); `neutral` is 500 |
 * | `contrast` | black |
 * | `text` | a semantic colour of `schemes`: its light or its dark token |
 *
 * With `dark: 'swap-ends'` (the Sass `$dark: swap-ends`) white and black trade places in the dark scheme, so
 * every shade, `neutral` included, is computed from the swapped ends there: `color('neutral-40', 'dark')` is
 * near the black end. The base colours (500) stay.
 *
 * `auto` as the text of a pair is the colour `text-auto` computes: the readable end on that background.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { ThemePalette } from "@telperion/palette";
 *
 * const palette = new ThemePalette({
 *   colors: { primary: "#1f5aa6" },
 *   black: "#111111",
 *   white: "#ffffff",
 *   schemes: { text: ["black", "neutral-40"], background: ["neutral-40", "neutral-910"] },
 * });
 *
 * palette.color("primary-300"); // "#789bcc"
 * palette.color("text", "dark"); // "#f4f4f4"
 * palette.problems([{ text: "text", background: "background", minimum: 7 }]); // []: AAA in both schemes
 *
 * const swapped = new ThemePalette({ colors: { primary: "#1f5aa6" }, black: "#1a1a1a", dark: "swap-ends" });
 *
 * swapped.color("white", "dark"); // "#1a1a1a"
 * swapped.problems([{ text: "neutral-600", background: "white" }]); // light and dark, each with its own shades
 * ```
 * * * *
 */
export class ThemePalette {
  /** The dark end of every scale when the config names none */
  static readonly DEFAULT_BLACK = '#000000';

  /** The light end of every scale when the config names none */
  static readonly DEFAULT_WHITE = '#ffffff';

  /** The text of a pair whose colour the browser computes from its background */
  static readonly AUTO = 'auto';

  /** The dark end of every scale, `#rrggbb` */
  readonly black: string;

  /** The light end of every scale, `#rrggbb` */
  readonly white: string;

  readonly #colors: ReadonlyMap<string, string>;
  readonly #schemes: PaletteSchemes;
  readonly #ends: Readonly<Record<ColorScheme, PaletteEnds>>;

  constructor({ colors, black = ThemePalette.DEFAULT_BLACK, white = ThemePalette.DEFAULT_WHITE, schemes = {}, dark }: PaletteConfig) {
    this.black = ThemePalette.#hex(black);
    this.white = ThemePalette.#hex(white);
    this.#colors = new Map(Object.entries(colors).map(([name, color]) => [name, ThemePalette.#hex(color)]));
    this.#schemes = schemes;

    const light = { black: this.black, white: this.white };
    const darkEnds: Readonly<Record<string, PaletteEnds>> = { 'swap-ends': { black: this.white, white: this.black } };

    this.#ends = { light, dark: darkEnds[dark ?? ''] ?? light };
  }

  /** The names of the base colours */
  get names(): readonly string[] {
    return [...this.#colors.keys()];
  }

  /**
   * The colour of a token as `#rrggbb`.
   * @param token A token: `primary`, `primary-300`, `neutral-40`, `black`, a semantic colour…
   * @param scheme Which of a semantic colour's pair to read. Default `light`
   * @throws RangeError for a token the palette does not have
   */
  color(token: string, scheme: ColorScheme = 'light'): string {
    const pair = this.#schemes[token];
    const [, name = '', shade] = /^(.+?)(?:-(\d+))?$/.exec(token) ?? [];

    return pair ? this.color(pair[scheme === 'light' ? 0 : 1], scheme) : this.#shade(name, shade === undefined ? 500 : Number(shade), token, scheme);
  }

  /** The readable text colour on `color`: the palette's black or white, whichever contrasts more with it */
  readable(color: string): string {
    return contrastRatio(color, this.black) >= contrastRatio(color, this.white) ? this.black : this.white;
  }

  /** The WCAG 2 contrast ratio of two tokens, in a scheme (default `light`); `text` may be `auto`, the readable end on `background` */
  contrast(text: string, background: string, scheme: ColorScheme = 'light'): number {
    const behind = this.color(background, scheme);

    return contrastRatio(text === ThemePalette.AUTO ? this.readable(behind) : this.color(text, scheme), behind);
  }

  /**
   * The pairs that are not readable enough, in each of `schemes` (default both): empty when every pair has at
   * least its `minimum` contrast (default `WCAG_CONTRAST.AA`, 4.5). For a test: `expect(palette.problems(pairs)).toEqual([])`
   * lists every pair that fails with its ratio.
   */
  problems(pairs: readonly ContrastPair[], schemes: readonly ColorScheme[] = ['light', 'dark']): ContrastProblem[] {
    return schemes.flatMap(scheme => pairs
      .map(({ text, background, minimum = WCAG_CONTRAST.AA }) => ({ text, background, minimum, scheme, ratio: this.contrast(text, background, scheme) }))
      .filter(({ ratio, minimum }) => ratio < minimum));
  }

  /** The ends of every scale in a scheme: the light ones, or in the dark scheme swapped with `dark: 'swap-ends'` */
  ends(scheme: ColorScheme = 'light'): PaletteEnds {
    return this.#ends[scheme];
  }

  /** A shade (0–1000) of a base colour, of `neutral`, or one of the ends, in a scheme's ends */
  #shade(name: string, shade: number, token: string, scheme: ColorScheme): string {
    const { black, white } = this.#ends[scheme];
    const ends: Readonly<Record<string, string>> = { black, white, contrast: black };
    const scale = name === 'neutral' ? mixOklab(black, white, shade / 1000) : undefined;
    const base = this.#colors.get(name);

    return ends[name] ?? scale ?? (base === undefined ? ThemePalette.#unknown(token) : ThemePalette.#towards(base, shade, black, white));
  }

  /** A shade of a base colour: below 500 mixed with white, above it with black, as the Sass mixin mixes it */
  static #towards(base: string, shade: number, black: string, white: string): string {
    return shade <= 500 ? mixOklab(base, white, shade / 500) : mixOklab(base, black, 1 - (shade - 500) / 500);
  }

  static #hex(color: string): string {
    return rgbToHex(hexToRgb(color));
  }

  static #unknown(token: string): never {
    throw new RangeError(`No colour ${JSON.stringify(token)} in the palette`);
  }
}
