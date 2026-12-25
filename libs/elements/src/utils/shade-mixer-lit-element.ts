import { css, type CSSResult, LitElement } from "lit";
import { property } from "lit/decorators.js";
import { minMax } from "@telperion/js-utils/math/min-max";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

export type PredefinedColors = "contrast" | "primary" | "secondary" | "tertiary" | "quaternary" | "success" | "danger" | "warning" | "neutral";
export type ShadeMixerType = "none" | "black" | "white";

/**
 * Base class that powers Telperion's shared color/design system.
 *
 * Elements that extend `ShadeMixerLitElement` participate in a fully themable
 * palette driven entirely by CSS custom properties. The class:
 *
 * 1. Auto-injects a default palette onto `:root` &mdash; `--tp-color-white`,
 *    `--tp-color-black`, `--tp-color-contrast`, `--tp-color-primary`,
 *    `--tp-color-secondary`, `--tp-color-tertiary`, `--tp-color-quaternary`,
 *    `--tp-color-success`, `--tp-color-danger`, `--tp-color-warning`, and
 *    `--tp-color-neutral`. Override any of them at `:root` or any ancestor to
 *    re-theme every shade-mixer-aware element underneath.
 * 2. Exposes `shadedElementStyles` &mdash; a `css` block that resolves the
 *    selected `color` to `--tp-element-color`, applies the `shade`/`mixer`
 *    math, and exposes the result as `--tp-calc-element-color` and
 *    `--tp-calc-contrast-color` for consumers (variants, hover, focus, …).
 *    Subclasses include it once in their own host rule.
 * 3. Provides three reflected attributes that drive the math:
 *    - `color` &mdash; palette token name (predefined or custom).
 *    - `shade` (`0`&ndash;`1000`, default `500`) &mdash; lighten/darken the
 *      resolved color (`<500` mixes white, `>500` mixes black).
 *    - `mixer` (`none` / `black` / `white`) &mdash; read-only output, auto-set
 *      whenever `shade` changes.
 *
 * **Adding custom color tokens.** If the predefined names are not enough,
 * declare a new selector that supplies `--tp-element-color`:
 *
 * ```css
 * tp-button[color="brand"] {
 *   --tp-element-color: hsl(265 75% 45%);
 * }
 * ```
 *
 * The shade math, hover/focus styles, and contrast color all derive from this
 * one variable, so the new token "just works" with `shade`, `variant`, etc.
 * The contrast color is black or white; `--tp-contrast-*`, which `@telperion/palette`
 * writes, name the ends of a palette with a softer black or white.
 */
export class ShadeMixerLitElement extends LitElement {
  static rootStyles = (() => {
    const style = css`
      @layer properties {
        :root {
          --tp-color-white: hsl(0 0% 100%);
          --tp-color-black: hsl(0 0% 0%);
          --tp-color-contrast: var(--tp-color-black);
          --tp-color-primary: hsl(220 90% 56%);
          --tp-color-secondary: hsl(340 82% 52%);
          --tp-color-tertiary: hsl(50 100% 50%);
          --tp-color-quaternary: hsl(120 100% 40%);
          --tp-color-success: hsl(140 70% 40%);
          --tp-color-danger: hsl(0 70% 50%);
          --tp-color-warning: hsl(45 100% 50%);
          --tp-color-neutral: color-mix(in oklab, var(--tp-color-white) 50%, var(--tp-color-black) 50%);
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  /**
   * The text color on `background`, a CSS color: the palette's white where that contrasts more,
   * else its black. See {@link shadedElementStyles} for how it is computed.
   */
  static contrastOf = (background: CSSResult): CSSResult => css`color(from ${background} xyz-d65
      calc(var(--tp-contrast-black-x, 0) + clamp(0, (var(--tp-contrast-threshold, 0.17913) - y) * 100000, 1) * (var(--tp-contrast-white-x, 0.95046) - var(--tp-contrast-black-x, 0)))
      calc(var(--tp-contrast-black-y, 0) + clamp(0, (var(--tp-contrast-threshold, 0.17913) - y) * 100000, 1) * (var(--tp-contrast-white-y, 1) - var(--tp-contrast-black-y, 0)))
      calc(var(--tp-contrast-black-z, 0) + clamp(0, (var(--tp-contrast-threshold, 0.17913) - y) * 100000, 1) * (var(--tp-contrast-white-z, 1.08906) - var(--tp-contrast-black-z, 0))))`;

  /**
   * The color math. It works in every supported engine (Safari 17, Chrome 119, Firefox 128).
   *
   * - Shade: `--tp-shade` (written on the host by {@link willUpdate}); `attr(shade type(<number>))`
   *   where typed `attr()` exists.
   * - Mixer: `[mixer]` attribute selectors.
   * - Contrast: computed from the luminance of the shaded color with relative color syntax: the
   *   palette's white where that contrasts more, else its black. `contrast-color()` would give pure
   *   black and white only, and mapping those to the palette's needs `if()`, which Firefox lacks.
   *   The ends are numbers (`--tp-contrast-*`, written by `@telperion/palette`), not
   *   `--tp-color-black` and `-white`: those may trade places in a dark theme.
   *
   * `@supports` tests a real property, not a custom one: a custom property accepts any value, so
   * `@supports (--x: attr(…))` would always pass.
   */
  static shadedElementStyles = css`
    --tp-element-color: var(--tp-color-primary);
    --tp-shade-attr: var(--tp-shade, 500);
    --tp-shade-mixer-color: var(--tp-color-white);
    --tp-shade-mixer-percent: 100%;
    --tp-calc-element-color: color-mix(in oklab, var(--tp-element-color) var(--tp-shade-mixer-percent), var(--tp-shade-mixer-color) calc(100% - var(--tp-shade-mixer-percent)));
    --tp-calc-contrast-color: ${ShadeMixerLitElement.contrastOf(css`var(--tp-calc-element-color)`)};

    @supports (width: attr(x type(<length>))) {
      --tp-shade-attr: attr(shade type(<number>), 500);
    }

    &[mixer="black"] {
      --tp-shade-mixer-color: var(--tp-color-black);
      --tp-shade-mixer-percent: calc(100% - ((var(--tp-shade-attr) - 500) / 500 * 100%));
    }

    &[mixer="white"] {
      --tp-shade-mixer-percent: calc(100% - ((500 - var(--tp-shade-attr)) / 500 * 100%));
    }

    &[color="contrast"] { --tp-element-color: var(--tp-color-contrast); }
    &[color="primary"] { --tp-element-color: var(--tp-color-primary); }
    &[color="secondary"] { --tp-element-color: var(--tp-color-secondary); }
    &[color="tertiary"] { --tp-element-color: var(--tp-color-tertiary); }
    &[color="quaternary"] { --tp-element-color: var(--tp-color-quaternary); }
    &[color="success"] { --tp-element-color: var(--tp-color-success); }
    &[color="danger"] { --tp-element-color: var(--tp-color-danger); }
    &[color="warning"] { --tp-element-color: var(--tp-color-warning); }
    &[color="neutral"] { --tp-element-color: var(--tp-color-neutral); }
  `;

  @property({ type: String, reflect: true })
  color: PredefinedColors | string = "contrast";

  @property({ type: Number, reflect: true, converter(value, type) {
    const num = Number(value);
    return isNaN(num) ? 500 : minMax(0, 1000, num);
  }})
  shade: number = 500;

  @property({ type: String, reflect: true })
  mixer: ShadeMixerType = "none";

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has("shade")) {
      this.mixer = this.shade === 500 ? "none" : this.shade > 500 ? "black" : "white";
      // The shade as a number for the color math in engines without typed attr()
      this.style.setProperty("--tp-shade", String(this.shade));
    }
  }
}
