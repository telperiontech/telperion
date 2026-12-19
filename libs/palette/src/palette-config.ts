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
}

/** Semantic colours by name, each a palette token for light and one for dark */
export type PaletteSchemes = Readonly<Record<string, readonly [light: string, dark: string]>>;

/** Which of a semantic colour's pair to read */
export type ColorScheme = 'light' | 'dark';

/** A pair of colours to check, text and its background, by token, and the contrast it needs */
export interface ContrastPair {
  /** The text (or icon, or border) colour */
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
