import { ReactiveElement, css } from "lit";
import type { PropertyValues } from "lit";
import { property } from "lit/decorators.js";

import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { adoptStyles } from "@telperion/dom-utils/style/adopt-styles";
import { IconSets } from "./icon-sets";
import { IconSprite } from "./icon-sprite";
import { MaterialSymbols } from "./material-symbols-source";
// The built-in icon sets register themselves.
import "./simple-icons-sprite";
import "./thesvg-sprite";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A framework-agnostic icon element. Families:
     *
     * - `material` (default) &mdash; Material Symbols glyphs via font ligatures.
     *   Pick icons from https://fonts.google.com/icons. Where the fonts load
     *   from is set with `MaterialSymbols.setSource()`.
     * - `simple-icons` &mdash; brand icons from https://simpleicons.org via
     *   `<tp-icon family="simple-icons" slug="facebook">`.
     * - `thesvg` &mdash; multi-color brand icons from https://thesvg.org via
     *   `<tp-icon family="thesvg" slug="google" variant="mono">`.
     * - any set registered with `IconSets.register(name, { resolve })` via
     *   `<tp-icon family="name" slug="…">`.
     *
     * Renders into the **light DOM** so the host's utility classes are styled by
     * the consumer's Tailwind v4 build. Works in any root: inside a shadow root
     * it adopts its own styles there and gives the root a copy of the icon-set
     * symbols it uses.
     *
     * A `ReactiveElement`, not a `LitElement`: it renders no template, so its
     * children carry no Lit markers. A copy made with `cloneNode` and kept in
     * sync by `DomClone` (as `<tp-selected-content>` shows the selected option)
     * then has no markers of its own that rebuilding its children could remove.
     *
     * @example
     * ```html
     * <tp-icon>home</tp-icon>
     * <tp-icon family="material" variant="round" filled>favorite</tp-icon>
     * <tp-icon family="simple-icons" slug="facebook" style="color:#1877F2"></tp-icon>
     * ```
     */
    "tp-icon": IconElement;
  }
}

const HOST_CLASSES = [
  "font-normal",
  "not-italic",
  "text-2xl",
  "leading-none",
  "normal-case",
  "tracking-normal",
  "inline-block",
  "whitespace-nowrap",
  "select-none",
];

/**
 * `<tp-icon>` &mdash; an icon of a `family`: Material Symbols by name (`<tp-icon>home</tp-icon>`, the
 * default), brand icons of `simple-icons` or `thesvg` by `slug`, or a set registered with `IconSets`.
 */
export class IconElement extends ReactiveElement {
  /** Document-level styles, adopted once as a constructed stylesheet. */
  private static readonly GLOBAL_STYLE = css`
      /* What the host classes do, for roots the consumer's utilities do not reach (a shadow root):
         in @layer base, so the utilities and any unlayered rule win. */
      @layer base {
        tp-icon {
          display: inline-block;
          font-size: 1.5rem;
          font-weight: 400;
          font-style: normal;
          line-height: 1;
          text-transform: none;
          letter-spacing: 0;
          white-space: nowrap;
          user-select: none;
          -webkit-user-select: none;
        }
      }

      tp-icon[family="material"] {
        font-family: 'Material Symbols Outlined';
        font-variation-settings:
          'FILL' var(--tp-icon-fill, 0),
          'wght' var(--tp-icon-weight, 400),
          'GRAD' var(--tp-icon-grade, 0),
          'opsz' var(--tp-icon-opsz, 24);
        word-wrap: normal;
        direction: ltr;
        font-feature-settings: 'liga';
        -webkit-font-smoothing: antialiased;
      }

      tp-icon[family="material"][variant="round"] {
        font-family: 'Material Symbols Rounded';
      }

      tp-icon[family="material"][variant="sharp"] {
        font-family: 'Material Symbols Sharp';
      }

      tp-icon[filled] {
        --tp-icon-fill: 1;
      }

      /* The axes as numbers: from the --tp-icon-*-attr properties the element writes on itself,
         from typed attr() where the engine has it (only Chromium; elsewhere attr() would make
         font-variation-settings invalid). @supports tests a real property: a custom one accepts
         any value. */
      tp-icon[grade] {
        --tp-icon-grade: var(--tp-icon-grade-attr, 0);
      }

      tp-icon[weight] {
        --tp-icon-weight: var(--tp-icon-weight-attr, 400);
      }

      tp-icon[optical-size] {
        --tp-icon-opsz: var(--tp-icon-opsz-attr, 24);
      }

      @supports (width: attr(x type(<length>))) {
        tp-icon[grade] {
          --tp-icon-grade: attr(grade type(<number>), 0);
        }

        tp-icon[weight] {
          --tp-icon-weight: attr(weight type(<number>), 400);
        }

        tp-icon[optical-size] {
          --tp-icon-opsz: attr(optical-size type(<number>), 24);
        }
      }

      /* Inline, as an <svg> is by default: Tailwind's preflight makes every svg a block (in @layer
         base, which these unlayered rules win over), and a block svg drops vertical-align, so the
         icon would sit on the baseline instead of a little below it, as a glyph does. */
      tp-icon:not([family="material"]) > svg {
        display: inline;
        height: 1em;
        width: auto;
        fill: currentColor;
        vertical-align: -0.125em;
      }

      tp-icon[family="thesvg"] > svg {
        fill: initial;
      }
    `;

  static {
    adoptDocumentStyles(this.GLOBAL_STYLE);
  }

  /**
   * A new `<svg>` that shows the symbol `id` of the sprite. The symbol's size is its `viewBox`, so
   * it has an intrinsic aspect ratio: `width: auto` then follows `height: 1em` instead of the SVG
   * default of 300x150.
   */
  private static svgFor(id: string, viewBox: string): SVGSVGElement {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", IconElement.outerViewBox(viewBox));

    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#${id}`);
    svg.appendChild(use);

    return svg;
  }

  /**
   * The `viewBox` of the outer `<svg>`: the symbol's size, from the origin. `<use>` maps the
   * symbol's own `viewBox` onto it, wherever that starts (Material Symbols' `0 -960 960 960`); the
   * same `viewBox` on the outer `<svg>` would show the area left of and above the drawn icon.
   */
  private static outerViewBox(viewBox: string): string {
    const [, , width, height] = viewBox.trim().split(/[\s,]+/);

    return `0 0 ${width} ${height}`;
  }

  /** Icon family. */
  @property({ reflect: true })
  family: "material" | "simple-icons" | "thesvg" | (string & {}) = "material";

  /**
   * Icon variant. Per-family interpretation:
   * - `material`: `"outlined" | "round" | "sharp"` (default `"outlined"`).
   * - `thesvg`: any theSVG variant slug, e.g. `"default"`, `"mono"`,
   *   `"wordmark"`. Defaults to `"default"` when no `variant` attribute is set.
   * - registered sets: passed to the set's `resolve`; without a `variant`
   *   attribute, the set's `defaultVariant`.
   */
  @property({ reflect: true })
  variant?: string;

  /** Whether the glyph should be filled (FILL axis = 1). */
  @property({ type: Boolean, reflect: true })
  filled = false;

  /** Material Symbols GRAD axis (-25..200). */
  @property({ type: Number, reflect: true })
  grade = 0;

  /** Material Symbols wght axis (100..700). */
  @property({ type: Number, reflect: true })
  weight = 400;

  /** Material Symbols opsz axis (20..48). Reflects as `optical-size` attribute. */
  @property({ type: Number, reflect: true, attribute: "optical-size" })
  opticalSize = 24;

  /** Icon name for every family but `material` (which uses the text content). */
  @property({ reflect: true })
  slug?: string;

  /** Reflected while an icon-set icon is being resolved. */
  @property({ type: Boolean, reflect: true })
  loading = false;

  /** Reflected when the most recent icon-set icon failed to load. */
  @property({ type: Boolean, reflect: true })
  errored = false;

  #requestToken: symbol | null = null;
  #injected: SVGSVGElement | null = null;
  /** Sprite id of the icon-set icon shown, once loaded: provided to the root the element moves to. */
  #symbolId: string | null = null;
  /** Whether `aria-label` was set from an icon's `<title>` (not by the consumer). */
  #autoLabel = false;

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.classList.add(...HOST_CLASSES);

    const root = this.getRootNode();

    // The document has the styles already; a shadow root, which document styles do not reach, gets them here.
    adoptStyles(root, IconElement.GLOBAL_STYLE);

    if (this.#symbolId) IconSprite.provide(root, this.#symbolId);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // The axes as numbers for the variation settings in engines without typed attr()
    if (changed.has("grade")) this.style.setProperty("--tp-icon-grade-attr", String(this.grade));
    if (changed.has("weight")) this.style.setProperty("--tp-icon-weight-attr", String(this.weight));
    if (changed.has("opticalSize")) this.style.setProperty("--tp-icon-opsz-attr", String(this.opticalSize));

    if (
      !changed.has("family") &&
      !changed.has("slug") &&
      !changed.has("variant")
    ) return;

    if (this.family === "material") {
      MaterialSymbols.request(this.variant ?? "outlined");

      if (changed.has("family")) this.#clearRemoteIcon();
    } else if (this.slug) {
      void this.#renderSetIcon(this.family, this.slug);
    } else {
      this.#clearRemoteIcon();
    }
  }

  /**
   * Render `slug` of the icon set `family`: wait for the set to be
   * registered and the icon to load, insert the `<use>` reference, then
   * report it.
   */
  async #renderSetIcon(family: string, slug: string): Promise<void> {
    const token = (this.#requestToken = Symbol("tp-icon-request"));
    const consumerLabel = this.hasAttribute("aria-label") && !this.#autoLabel;

    this.loading = true;
    this.errored = false;
    this.#removeInjected();

    if (!IconSets.has(family)) {
      await IconSets.whenDefined(family);

      if (this.#requestToken !== token) return;
    }

    const variant = this.variant ?? IconSets.defaultVariant(family);
    const id = IconSets.symbolId(family, slug, variant);

    try {
      const meta = await IconSets.load(family, slug, variant);

      if (this.#requestToken !== token) return;

      // Inserted once loaded, with its viewBox: the <use> cannot paint before
      // the symbol is in the sprite, and WebKit keeps the 300px default width
      // of an <svg> laid out before it had a viewBox.
      const svg = this.#svgOf(id) ?? this.appendChild(IconElement.svgFor(id, meta.viewBox));

      this.#injected = svg;
      // `<use href>` resolves in the element's own tree: a shadow root needs its own copy.
      IconSprite.provide(this.getRootNode(), id);
      this.#symbolId = id;
      this.loading = false;

      if (meta.title && !consumerLabel) {
        this.setAttribute("aria-label", meta.title);
        this.#autoLabel = true;
        svg.removeAttribute("aria-hidden");
      }

      this.dispatchEvent(
        new CustomEvent("tp-icon-load", { bubbles: true, composed: true, detail: meta }),
      );
    } catch (error) {
      if (this.#requestToken !== token) return;

      this.loading = false;
      this.errored = true;
      this.#removeInjected();

      this.dispatchEvent(
        new CustomEvent("tp-icon-error", {
          bubbles: true,
          composed: true,
          detail: { family, slug, variant, error },
        }),
      );
    }
  }

  #clearRemoteIcon(): void {
    this.#requestToken = null;
    this.#symbolId = null;
    this.loading = false;
    this.errored = false;
    this.#removeInjected();

    if (this.#autoLabel) this.removeAttribute("aria-label");
    this.#autoLabel = false;
  }

  /**
   * The `<svg>` among the children that shows the symbol `id`. A copy of the element (`cloneNode`,
   * as `<tp-selected-content>` makes) arrives with the original's: it takes that one rather than
   * adding its own, so it keeps the original's structure, which `DomClone` mirrors node by node.
   * The original inserts it only once loaded, so it has its `viewBox` already.
   */
  #svgOf(id: string): SVGSVGElement | undefined {
    return Array.from(this.children).find(
      (child): child is SVGSVGElement =>
        child instanceof SVGSVGElement && child.querySelector(":scope > use")?.getAttribute("href") === `#${id}`,
    );
  }

  #removeInjected(): void {
    if (this.#injected && this.#injected.parentNode === this) {
      this.removeChild(this.#injected);
    }
    this.#injected = null;
    this.#symbolId = null;
  }
}

if (!customElements.get("tp-icon")) customElements.define("tp-icon", IconElement);
