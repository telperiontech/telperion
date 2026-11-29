/*
 * Turns SVG markup into a sanitised `<symbol>` for the shared icon sprite.
 *
 * The markup comes from an icon set's resolver (a CDN, the app's own files, a
 * string bundled into the app), so it is parsed as XML and cleaned before it
 * reaches the document: scripts, foreign content, event handlers and links to
 * anything but the symbol itself are dropped. Internal ids are namespaced per
 * symbol so icons with the same gradient ids (`a`, `b`, …) can share the
 * sprite.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** A parsed icon, ready to be appended to the sprite. */
export interface ParsedSvgSymbol {
  symbol: SVGSymbolElement;
  /** `viewBox` of the source `<svg>` (synthesised from width/height, or `0 0 24 24`). */
  viewBox: string;
  /** Text of the source's first `<title>`, if any. */
  title?: string;
}

export class SvgSymbol {
  /** Elements that can run script or embed other documents. */
  static readonly #FORBIDDEN_ELEMENTS = ["script", "foreignObject", "iframe", "object", "embed", "audio", "video"];

  /**
   * SVG presentation attributes that cascade to children. Whatever subset the
   * source `<svg>` root sets is forwarded onto the `<symbol>`, so unpainted
   * descendants keep their inherited paint when rendered via `<use>`.
   */
  static readonly #PRESENTATION_ATTRS = [
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-opacity",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "stroke-dasharray",
    "stroke-dashoffset",
    "color",
    "opacity",
  ] as const;

  /**
   * Parse `markup` into a `<symbol id="${id}">`. Throws when the markup is not
   * an SVG document.
   */
  static parse(markup: string, id: string): ParsedSvgSymbol {
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");

    if (doc.querySelector("parsererror")) {
      throw new Error(`[tp-icon] Failed to parse SVG for "${id}"`);
    }

    const root = doc.documentElement;

    if (!root || root.nodeName.toLowerCase() !== "svg") {
      throw new Error(`[tp-icon] No <svg> root for "${id}"`);
    }

    const title = root.querySelector("title")?.textContent?.trim() || undefined;
    const viewBox = SvgSymbol.#viewBox(root);
    const symbol = document.createElementNS(SVG_NS, "symbol");
    symbol.setAttribute("id", id);
    symbol.setAttribute("viewBox", viewBox);
    SvgSymbol.#forwardPresentationAttrs(root, symbol);

    for (const child of Array.from(root.childNodes)) {
      symbol.appendChild(document.importNode(child, true));
    }
    SvgSymbol.#sanitize(symbol);
    SvgSymbol.#namespaceIds(symbol, id);

    return { symbol, viewBox, title };
  }

  /** Drop forbidden elements, event handlers and links that leave the symbol. */
  static #sanitize(root: Element): void {
    for (const name of SvgSymbol.#FORBIDDEN_ELEMENTS) {
      root.querySelectorAll(name).forEach(el => el.remove());
    }

    SvgSymbol.#walk(root, el => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.localName.toLowerCase();
        const value = attr.value.trim();
        const isHref = name === "href" && (attr.namespaceURI === null || attr.namespaceURI === XLINK_NS);

        if (name.startsWith("on")) {
          el.removeAttributeNode(attr);
        } else if (isHref && !value.startsWith("#") && !/^data:image\/(png|jpe?g|gif|webp);/i.test(value)) {
          el.removeAttributeNode(attr);
        } else if (/javascript:/i.test(value)) {
          el.removeAttributeNode(attr);
        }
      }
    });
  }

  /**
   * Pick the most accurate `viewBox`: the explicit attribute, else one
   * synthesised from `width`/`height` (units stripped), else `0 0 24 24`.
   */
  static #viewBox(root: Element): string {
    const explicit = root.getAttribute("viewBox");

    if (explicit) return explicit;

    const width = SvgSymbol.#dimension(root.getAttribute("width"));
    const height = SvgSymbol.#dimension(root.getAttribute("height"));

    if (width !== null && height !== null) return `0 0 ${width} ${height}`;

    return "0 0 24 24";
  }

  static #dimension(value: string | null): number | null {
    if (value === null) return null;

    const match = /^([\d.]+)/.exec(value.trim());

    if (!match) return null;

    const num = Number(match[1]);

    return Number.isFinite(num) && num > 0 ? num : null;
  }

  static #forwardPresentationAttrs(source: Element, target: Element): void {
    for (const name of SvgSymbol.#PRESENTATION_ATTRS) {
      const value = source.getAttribute(name);

      if (value !== null) target.setAttribute(name, value);
    }
  }

  /**
   * Rename every descendant `id` to `${prefix}-${id}` and rewrite the
   * references to it: `url(#a)` (bare or quoted) in any attribute, and
   * `href="#a"` / `xlink:href="#a"`.
   */
  static #namespaceIds(root: Element, prefix: string): void {
    const renames = new Map<string, string>();

    for (const child of Array.from(root.children)) {
      SvgSymbol.#walk(child, el => {
        const id = el.getAttribute("id");

        if (id) {
          const next = `${prefix}-${id}`;
          el.setAttribute("id", next);
          renames.set(id, next);
        }
      });
    }

    if (renames.size === 0) return;

    const urlPatterns = Array.from(renames, ([oldId, newId]) => ({
      regex: new RegExp(`url\\((["']?)#${SvgSymbol.#escapeRegExp(oldId)}\\1\\)`, "g"),
      replacement: `url($1#${newId}$1)`,
    }));

    for (const child of Array.from(root.children)) {
      SvgSymbol.#walk(child, el => {
        for (const attr of Array.from(el.attributes)) {
          if (attr.name === "id") continue;

          let value = attr.value;

          if (value.includes("url(")) {
            value = urlPatterns.reduce((v, { regex, replacement }) => v.replace(regex, replacement), value);
          }

          const isHref =
            attr.name === "href" ||
            attr.name === "xlink:href" ||
            (attr.namespaceURI === XLINK_NS && attr.localName === "href");

          if (isHref && value.startsWith("#")) {
            value = `#${renames.get(value.slice(1)) ?? value.slice(1)}`;
          }

          if (value !== attr.value) attr.value = value;
        }
      });
    }
  }

  static #walk(root: Element, visit: (el: Element) => void): void {
    visit(root);

    for (const child of Array.from(root.children)) SvgSymbol.#walk(child, visit);
  }

  static #escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
