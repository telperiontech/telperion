import { adoptDocumentStyles } from '@telperion/dom-utils/style/adopt-document-styles';
import { css, unsafeCSS } from 'lit';

/** A light and a dark step of one colour */
export type ColorPair = readonly [light: string, dark: string];

/**
 * The library's defaults in the page's CSS: the validated categorical palette and how the series without a
 * colour of their own get one from it, in the `tpc-defaults` cascade layer.
 *
 * | Custom property | Meaning |
 * | --- | --- |
 * | `--tpc-default-color-1` … `-8` | The default palette, `light-dark()` pairs |
 * | `--tpc-series-default-color-1` … `-8` | The colour of the Nth series without one of its own (default: the palette's Nth) |
 * | `--tpc-series-color` | One series' colour; `tpc-series:nth-of-type(N)` defaults to the Nth series default |
 *
 * Every rule is in `@layer tpc-defaults`, so any unlayered product CSS wins, whatever its specificity and
 * load order.
 */
export class ChartDefaults {
  /**
   * The default categorical order, light and dark. It passes `chartColorProblems` (`@telperion/charts/colors`)
   * in both modes (light on white, dark on `#191919`): lightness band, chroma, colour-blind and normal-vision
   * separation of neighbours, and 3:1 against the surface.
   */
  static readonly PALETTE: readonly ColorPair[] = Object.freeze([
    ['#257de0', '#338ced'],
    ['#d9581c', '#e76624'],
    ['#00866c', '#00a888'],
    ['#b07800', '#d28e05'],
    ['#d6407f', '#e24d8b'],
    ['#008a17', '#0aac23'],
    ['#6a4ce2', '#9887ef'],
    ['#d9302f', '#eb6263'],
  ] as const);

  /** The stylesheet adopted into the document */
  static readonly STYLES = css`
    @layer tpc-defaults {
      :root {
        ${unsafeCSS(ChartDefaults.PALETTE.map(([light, dark], index) => `--tpc-default-color-${index + 1}: light-dark(${light}, ${dark});`).join('\n'))}
        ${unsafeCSS(ChartDefaults.PALETTE.map((_, index) => `--tpc-series-default-color-${index + 1}: var(--tpc-default-color-${index + 1});`).join('\n'))}
      }
      ${unsafeCSS(ChartDefaults.PALETTE.map((_, index) => `tpc-series:nth-of-type(${index + 1}) { --tpc-series-color: var(--tpc-series-default-color-${index + 1}); }`).join('\n'))}
    }
  `;

  /** Adopts {@link STYLES} into the document; repeated calls are harmless */
  static adopt(): void {
    adoptDocumentStyles(ChartDefaults.STYLES);
  }
}
