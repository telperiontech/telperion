/** What {@link MenuRegions} reads from a menu. */
export interface MenuRegionsHost extends HTMLElement {
  readonly anchor: HTMLElement | null;
  readonly target: string | null;
  readonly context: string | null;
  readonly parentAnchor: HTMLElement | null;
}

/** An element a menu belongs to, and how far up the path of an event it is. */
export interface MenuRegion {
  readonly element: HTMLElement;
  readonly depth: number;
}

/**
 * Which elements a menu opens from: its button and its context areas. They are looked up in the path of an
 * event rather than kept, so a selector also covers what is added to the page later.
 */
export class MenuRegions {
  static readonly #BUTTON = 'button, tp-button, summary, [role="button"], [role^="menuitem"]';

  readonly #menu: MenuRegionsHost;

  constructor(menu: MenuRegionsHost) {
    this.#menu = menu;
  }

  /** An element and what it is in, across shadow roots, as the path of an event from it. */
  static path(element: Element | null): EventTarget[] {
    const parent = element && (element.assignedSlot ?? element.parentElement ?? (element.getRootNode() as Partial<ShadowRoot>).host ?? null);

    return element ? [element, ...MenuRegions.path(parent)] : [];
  }

  /** The menu's button, when an event of `path` came from it. */
  button(path: readonly EventTarget[]): MenuRegion | null {
    const region = this.#find(path, this.#isButtonRegion);
    const button = region && this.#buttonIn(region.element);

    return button && path.includes(button) ? { element: button, depth: path.indexOf(button) } : null;
  }

  /** The context area an event of `path` came from. */
  area(path: readonly EventTarget[]): MenuRegion | null {
    return this.#find(path, this.#isArea);
  }

  /** The menu's button as the page is now: the first one, where its selector matches several. */
  get currentButton(): HTMLElement | null {
    const { anchor, target, parentAnchor } = this.#menu;
    const region = anchor
      ?? (target === null ? null : (this.#menu.getRootNode() as Document | ShadowRoot).querySelector<HTMLElement>(target))
      ?? (this.#usesParent ? parentAnchor : null);

    return region && this.#buttonIn(region);
  }

  /** Without `anchor`, `target` and `context` the parent has the button. */
  get #usesParent(): boolean {
    const { anchor, target, context } = this.#menu;

    return !anchor && target === null && context === null;
  }

  #isButtonRegion = (element: HTMLElement): boolean => {
    const { anchor, target, parentAnchor } = this.#menu;

    return anchor ? element === anchor : this.#matches(element, target) || (this.#usesParent && element === parentAnchor);
  };

  #isArea = (element: HTMLElement): boolean => {
    const { context, parentAnchor } = this.#menu;

    return context === "" ? element === parentAnchor : this.#matches(element, context);
  };

  /** Selectors are looked up in the menu's own tree, as `target` of `<tp-popover>` is. */
  #matches(element: HTMLElement, selector: string | null): boolean {
    return !!selector && element.getRootNode() === this.#menu.getRootNode() && element.matches(selector);
  }

  /** The button of a region: itself, or the first button in it that is not in the menu. */
  #buttonIn(region: HTMLElement): HTMLElement {
    const buttons = region.matches(MenuRegions.#BUTTON) ? [region] : [...region.querySelectorAll<HTMLElement>(MenuRegions.#BUTTON)];

    return buttons.find(button => !this.#menu.contains(button)) ?? region;
  }

  /** The innermost element of `path` that is wanted; the menu itself is not part of what is around it. */
  #find(path: readonly EventTarget[], wanted: (element: HTMLElement) => boolean): MenuRegion | null {
    const depth = path.findIndex(target => target instanceof HTMLElement && (target === this.#menu || wanted(target)));
    const element = path[depth];

    return element instanceof HTMLElement && element !== this.#menu ? { element, depth } : null;
  }
}
