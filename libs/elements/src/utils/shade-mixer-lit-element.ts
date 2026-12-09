import { css, LitElement } from "lit";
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
 *   --tp-element-on-color: var(--tp-color-white);
 * }
 * ```
 *
 * The shade math, hover/focus styles, and contrast color all derive from this
 * one variable, so the new token "just works" with `shade`, `variant`, etc.
 * `--tp-element-on-color` is the text color for engines that cannot compute the
 * contrast color (no relative color syntax, e.g. Safari 17).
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

          /* Text color on each palette color where the engine cannot compute it (no relative
             color syntax, e.g. Safari 17). Each is what contrast-color() picks for the default. */
          --tp-color-on-contrast: var(--tp-color-white);
          --tp-color-on-primary: var(--tp-color-black);
          --tp-color-on-secondary: var(--tp-color-black);
          --tp-color-on-tertiary: var(--tp-color-black);
          --tp-color-on-quaternary: var(--tp-color-black);
          --tp-color-on-success: var(--tp-color-black);
          --tp-color-on-danger: var(--tp-color-white);
          --tp-color-on-warning: var(--tp-color-black);
          --tp-color-on-neutral: var(--tp-color-black);
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  /**
   * The color math, written in layers: the first declarations work in every supported engine
   * (Safari 17, Chrome 114), and each `@supports` block below swaps in the newer CSS where the
   * engine has it.
   *
   * - Shade: `--tp-shade` (written on the host by {@link willUpdate}); `attr(shade type(<number>))`
   *   where typed `attr()` exists.
   * - Mixer: `[mixer]` attribute selectors.
   * - Contrast: the palette's `--tp-color-on-*` token; computed from the luminance with relative
   *   color syntax where it exists (the same black/white pick as `contrast-color()`);
   *   `contrast-color()` itself where it exists.
   *
   * `@supports` tests a real property, not a custom one: a custom property accepts any value, so
   * `@supports (--x: attr(…))` would always pass.
   */
  static shadedElementStyles = css`
    --tp-element-color: var(--tp-color-primary);
    --tp-element-on-color: var(--tp-color-on-primary);
    --tp-shade-attr: var(--tp-shade, 500);
    --tp-shade-mixer-color: var(--tp-color-white);
    --tp-shade-mixer-percent: 100%;
    --tp-calc-element-color: color-mix(in oklab, var(--tp-element-color) var(--tp-shade-mixer-percent), var(--tp-shade-mixer-color) calc(100% - var(--tp-shade-mixer-percent)));
    --tp-calc-contrast-color: var(--tp-element-on-color);

    @supports (width: attr(x type(<length>))) {
      --tp-shade-attr: attr(shade type(<number>), 500);
    }

    /* White when the color's luminance is under 0.17913, where black and white contrast equally. */
    @supports (color: color(from red xyz-d65 x y z)) {
      --tp-calc-contrast-color: color(from var(--tp-calc-element-color) xyz-d65
        calc(clamp(0, (0.17913 - y) * 100000, 1) * 0.9505)
        clamp(0, (0.17913 - y) * 100000, 1)
        calc(clamp(0, (0.17913 - y) * 100000, 1) * 1.089));
    }

    @supports (color: contrast-color(red)) {
      --tp-calc-contrast-color: contrast-color(var(--tp-calc-element-color));
    }

    &[mixer="black"] {
      --tp-shade-mixer-color: var(--tp-color-black);
      --tp-shade-mixer-percent: calc(100% - ((var(--tp-shade-attr) - 500) / 500 * 100%));
    }

    &[mixer="white"] {
      --tp-shade-mixer-percent: calc(100% - ((500 - var(--tp-shade-attr)) / 500 * 100%));
    }

    &[color="contrast"] { --tp-element-color: var(--tp-color-contrast); --tp-element-on-color: var(--tp-color-on-contrast); }
    &[color="primary"] { --tp-element-color: var(--tp-color-primary); --tp-element-on-color: var(--tp-color-on-primary); }
    &[color="secondary"] { --tp-element-color: var(--tp-color-secondary); --tp-element-on-color: var(--tp-color-on-secondary); }
    &[color="tertiary"] { --tp-element-color: var(--tp-color-tertiary); --tp-element-on-color: var(--tp-color-on-tertiary); }
    &[color="quaternary"] { --tp-element-color: var(--tp-color-quaternary); --tp-element-on-color: var(--tp-color-on-quaternary); }
    &[color="success"] { --tp-element-color: var(--tp-color-success); --tp-element-on-color: var(--tp-color-on-success); }
    &[color="danger"] { --tp-element-color: var(--tp-color-danger); --tp-element-on-color: var(--tp-color-on-danger); }
    &[color="warning"] { --tp-element-color: var(--tp-color-warning); --tp-element-on-color: var(--tp-color-on-warning); }
    &[color="neutral"] { --tp-element-color: var(--tp-color-neutral); --tp-element-on-color: var(--tp-color-on-neutral); }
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
