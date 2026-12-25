/**
 * The palette of a design system, as the Sass `palette()` mixin takes it: base colours by name, the ends of
 * every scale and the distance between shades
 */
export interface PaletteConfig {
  /** The base colours by name, `#rrggbb` or `#rgb`, e.g. `{ primary: '#1f5aa6' }` */
  readonly colors: Readonly<Record<string, string>>;
  /** The dark end of every scale. Default `#000000` */
  readonly black?: string;
  /** The light end of every scale. Default `#ffffff` */
  readonly white?: string;
  /** Semantic colours for light and dark, as the Sass `schemes()` mixin takes them: `{ text: ['black', 'neutral-40'] }` */
  readonly schemes?: PaletteSchemes;
  /**
   * How the dark scheme differs from the light one beyond `schemes`. `'swap-ends'`: white and black trade places
   * in the dark scheme, so every shade (mixed from them) flips, as the Sass `palette()` mixin writes it with
   * `$dark: swap-ends`. Default none: the shades are the same in both schemes
   */
  readonly dark?: PaletteDark;
}

/** How the dark scheme differs from the light one: `'swap-ends'` swaps white and black, and every shade with them */
export type PaletteDark = 'swap-ends';

/** Semantic colours by name, each a palette token for light and one for dark */
export type PaletteSchemes = Readonly<Record<string, readonly [light: string, dark: string]>>;

/** The ends of every scale in one scheme, `#rrggbb` */
export interface PaletteEnds {
  /** The `black` token: the end the shades above 500 are mixed with */
  readonly black: string;
  /** The `white` token: the end the shades below 500 are mixed with */
  readonly white: string;
}

/** Which of a semantic colour's pair to read */
export type ColorScheme = 'light' | 'dark';

/** A pair of colours to check, text and its background, by token, and the contrast it needs */
export interface ContrastPair {
  /** The text (or icon, or border) colour; `auto` for the one computed from `background` (`text-auto`) */
  readonly text: string;
  /** The colour behind it */
  readonly background: string;
  /** The least contrast ratio it needs. Default `WCAG_CONTRAST.AA` (4.5) */
  readonly minimum?: number;
}

/** A pair that is not readable enough in a scheme, and how far it is */
export interface ContrastProblem extends Required<ContrastPair> {
  readonly scheme: ColorScheme;
  /** The contrast ratio it has */
  readonly ratio: number;
}
