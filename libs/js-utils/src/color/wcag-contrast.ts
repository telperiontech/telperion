/**
 * The least contrast ratios WCAG 2 asks for, to compare with {@link contrastRatio}
 *
 * - `AA`: normal text, level AA (1.4.3)
 * - `AALarge`: large text (at least 18pt, or 14pt bold), level AA (1.4.3)
 * - `AAA`: normal text, level AAA (1.4.6)
 * - `AAALarge`: large text, level AAA (1.4.6)
 * - `NonText`: user interface components and graphics, level AA (1.4.11)
 *
 * #### Example
 * ```typescript
 * import { contrastRatio, WCAG_CONTRAST } from "@telperion/js-utils/color";
 *
 * const readable = contrastRatio(brandColor, '#ffffff') >= WCAG_CONTRAST.AA;
 * ```
 *
 * @see https://www.w3.org/TR/WCAG22/#contrast-minimum
 */
export const WCAG_CONTRAST = Object.freeze({
  AA: 4.5,
  AALarge: 3,
  AAA: 7,
  AAALarge: 4.5,
  NonText: 3,
} as const);

/**
 * A level of {@link WCAG_CONTRAST}
 */
export type WcagContrastLevel = keyof typeof WCAG_CONTRAST;
