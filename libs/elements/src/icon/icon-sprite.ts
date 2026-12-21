/*
 * The one shared `<svg data-tp-icons>` sprite at the end of `document.body`.
 * Every icon set's symbols live here; `<tp-icon>` instances reference them
 * with `<use href="#…">`, so each icon is in the DOM once.
 *
 * `<use href>` resolves in the tree of the `<use>` itself, so a `<tp-icon>`
 * inside a shadow root cannot reach the document's sprite: such a root gets
 * its own sprite, as its first child, holding copies of the symbols its icons
 * use (`provide`).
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

  /**
   * Makes the symbol `id` reachable from `root`, the root a `<tp-icon>` renders
   * in: a shadow root gets a copy of the document's symbol in its own sprite,
   * replacing a copy that differs. The document holds the symbol already, and a
   * detached tree has nowhere to put it.
   */
  static provide(root: Node, id: string): void {
    const source = IconSprite.element && IconSprite.#find(IconSprite.element, id);
    const sprite = root instanceof ShadowRoot ? IconSprite.#ensureIn(root) : null;

    if (!source || !sprite) return;

    const copy = IconSprite.#find(sprite, id);

    if (copy?.isEqualNode(source)) return;

    copy?.remove();
    sprite.appendChild(source.cloneNode(true));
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
    const svg = IconSprite.#existing() ?? document.body.appendChild(IconSprite.#create());
    IconSprite.#svg = svg;

    return svg;
  }

  /** The sprite of a shadow root: its first child, outside whatever the root's owner renders after it. */
  static #ensureIn(root: ShadowRoot): SVGSVGElement {
    const existing = Array.from(root.children).find(
      (child): child is SVGSVGElement => child instanceof SVGSVGElement && child.hasAttribute(IconSprite.#MARKER),
    );

    return existing ?? IconSprite.#prepend(root);
  }

  static #prepend(root: ShadowRoot): SVGSVGElement {
    const svg = IconSprite.#create();
    root.prepend(svg);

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

    return svg;
  }
}
