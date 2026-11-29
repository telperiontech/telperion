/*
 * The one shared `<svg data-tp-icons>` sprite at the end of `document.body`.
 * Every icon set's symbols live here; `<tp-icon>` instances reference them
 * with `<use href="#…">`, so each icon is in the DOM once.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export class IconSprite {
  static readonly #MARKER = "data-tp-icons";
  static #svg: SVGSVGElement | null = null;

  /** Append `symbol`, replacing a symbol with the same id. */
  static add(symbol: SVGSymbolElement): void {
    const svg = IconSprite.#ensure();
    IconSprite.#find(svg, symbol.id)?.remove();
    svg.appendChild(symbol);
  }

  /** Remove the symbols with the given ids; drops the sprite once it is empty. */
  static remove(ids: Iterable<string>): void {
    const svg = IconSprite.#svg?.isConnected ? IconSprite.#svg : IconSprite.#existing();

    if (!svg) return;

    for (const id of ids) {
      IconSprite.#find(svg, id)?.remove();
    }

    if (!svg.querySelector("symbol")) {
      svg.remove();
      IconSprite.#svg = null;
    }
  }

  /** The sprite element, if it exists. */
  static get element(): SVGSVGElement | null {
    return IconSprite.#svg?.isConnected ? IconSprite.#svg : IconSprite.#existing();
  }

  static #find(svg: SVGSVGElement, id: string): Element | undefined {
    return Array.from(svg.children).find(child => child.id === id);
  }

  static #ensure(): SVGSVGElement {
    if (IconSprite.#svg?.isConnected) return IconSprite.#svg;

    // Survive HMR / several module instances: reuse an existing tagged sprite.
    const svg = IconSprite.#existing() ?? IconSprite.#create();
    IconSprite.#svg = svg;

    return svg;
  }

  static #existing(): SVGSVGElement | null {
    return document.querySelector<SVGSVGElement>(`svg[${IconSprite.#MARKER}]`);
  }

  static #create(): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute(IconSprite.#MARKER, "");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("xmlns", SVG_NS);
    svg.style.position = "absolute";
    svg.style.width = "0";
    svg.style.height = "0";
    svg.style.overflow = "hidden";
    document.body.appendChild(svg);

    return svg;
  }
}
