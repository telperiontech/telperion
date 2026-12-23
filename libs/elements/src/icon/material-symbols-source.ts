/*
 * Where `<tp-icon>` loads the Material Symbols fonts from.
 *
 * By default the element loads no font: the consumer imports
 * `@telperion/elements/icon/material-symbols.css` (Google Fonts) or ships its
 * own `@font-face`. `MaterialSymbols.setSource()` hands that job to the
 * element instead: it points each variant at a font file (the element writes
 * the `@font-face`) or at a stylesheet (the element adds a `<link>`), e.g. the
 * app's own copies, so no request leaves the app's origin. A variant's source
 * is added to `<head>` when the first icon of that variant connects.
 */

/** The Material Symbols variants, as `<tp-icon variant="…">` names them. */
export type MaterialSymbolsVariant = "outlined" | "round" | "sharp";

/**
 * Font files (`font`, any format the browser reads, woff2 recommended) or
 * stylesheets declaring the `@font-face` (`css`), per variant.
 */
export type MaterialSymbolsSource =
  | { font: (variant: MaterialSymbolsVariant) => string }
  | { css: (variant: MaterialSymbolsVariant) => string };

/**
 * Where `<tp-icon>` loads the Material Symbols fonts from. `MaterialSymbols.setSource()` points it at your
 * own font files or stylesheets; without it the app imports the CSS or ships an `@font-face` itself.
 */
export class MaterialSymbols {
  /** The `font-family` the element uses for each variant. */
  static readonly FAMILIES: Readonly<Record<MaterialSymbolsVariant, string>> = {
    outlined: "Material Symbols Outlined",
    round: "Material Symbols Rounded",
    sharp: "Material Symbols Sharp",
  };

  static readonly #MARKER = "data-tp-material-symbols";

  static #source: MaterialSymbolsSource | null = null;
  /** Variants an icon has asked for; their source is in `<head>` while one is set. */
  static readonly #requested = new Set<MaterialSymbolsVariant>();

  /**
   * Load the fonts from `source`. Variants already on the page switch to the
   * new source; `null` removes what the element added (back to the default:
   * the consumer's own CSS).
   *
   * @example
   * ```ts
   * MaterialSymbols.setSource({ font: variant => `/fonts/material-symbols-${variant}.woff2` });
   * MaterialSymbols.setSource({ css: variant => `/fonts/material-symbols-${variant}.css` });
   * ```
   */
  static setSource(source: MaterialSymbolsSource | null): void {
    MaterialSymbols.#source = source;
    MaterialSymbols.#requested.forEach(variant => MaterialSymbols.#inject(variant));
  }

  /** Called by `<tp-icon>` for each Material variant it renders. */
  static request(variant: string): void {
    if (!MaterialSymbols.#isVariant(variant) || MaterialSymbols.#requested.has(variant)) return;
    MaterialSymbols.#requested.add(variant);
    MaterialSymbols.#inject(variant);
  }

  /** Forget the source and remove what the element added. Meant for tests. */
  static reset(): void {
    MaterialSymbols.#source = null;
    MaterialSymbols.#requested.forEach(variant => MaterialSymbols.#node(variant)?.remove());
    MaterialSymbols.#requested.clear();
  }

  static #inject(variant: MaterialSymbolsVariant): void {
    MaterialSymbols.#node(variant)?.remove();

    const node = MaterialSymbols.#create(variant);

    if (!node) return;
    node.setAttribute(MaterialSymbols.#MARKER, variant);
    document.head.appendChild(node);
  }

  static #create(variant: MaterialSymbolsVariant): HTMLElement | null {
    const source = MaterialSymbols.#source;

    if (!source) return null;

    if ("css" in source) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = source.css(variant);

      return link;
    }

    // `display: block` hides the ligature text until the font has loaded.
    const style = document.createElement("style");
    style.textContent = `@font-face {
  font-family: '${MaterialSymbols.FAMILIES[variant]}';
  font-style: normal;
  font-weight: 100 700;
  font-display: block;
  src: url(${JSON.stringify(source.font(variant))});
}`;

    return style;
  }

  static #node(variant: MaterialSymbolsVariant): Element | null {
    return document.head.querySelector(`[${MaterialSymbols.#MARKER}="${variant}"]`);
  }

  static #isVariant(variant: string): variant is MaterialSymbolsVariant {
    return Object.hasOwn(MaterialSymbols.FAMILIES, variant);
  }
}
