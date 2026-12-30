import { TypeAhead } from "../utils/type-ahead";

/** Where a key moves the focus among the items. */
export type MenuMove = "first" | "last" | "next" | "previous";

/**
 * The items of one menu, read from the document whenever they are asked for: every element in it with a
 * `menuitem` role, those of its submenus left out.
 */
export class MenuItems {
  static readonly #ITEM = '[role^="menuitem"]';

  /** Becomes an item by itself, without a role of its own. */
  static readonly #IMPLICIT = ":is(a, button, tp-button):not([role])";

  static readonly #MOVES: Readonly<Record<MenuMove, (at: number, count: number) => number>> = {
    first: () => 0,
    last: (_at, count) => count - 1,
    next: (at, count) => (at + 1) % count,
    previous: (at, count) => (Math.max(at, 0) + count - 1) % count,
  };

  readonly #menu: HTMLElement;

  constructor(menu: HTMLElement) {
    this.#menu = menu;
  }

  /** The item an event of `path` came from, submenus included. */
  static from(path: readonly EventTarget[]): HTMLElement | null {
    return path.find((target): target is HTMLElement => target instanceof HTMLElement && target.matches(MenuItems.#ITEM)) ?? null;
  }

  /** Whether an item can have the focus: rendered and not `disabled`. One with `aria-disabled` can. */
  static reachable(item: HTMLElement): boolean {
    return !item.matches(":disabled, [disabled], [inert], [inert] *") && item.checkVisibility({ visibilityProperty: true });
  }

  /** Focuses an item; that of a `<tp-button href>` is the link in it. */
  static focus(item: HTMLElement): void {
    (item.shadowRoot?.querySelector<HTMLElement>("a[href]") ?? item).focus();
  }

  /** The items the focus can go to, in document order. */
  get reachable(): readonly HTMLElement[] {
    return this.#own(MenuItems.#ITEM).filter(MenuItems.reachable);
  }

  /** The item that has the focus. */
  get focused(): HTMLElement | null {
    return this.reachable.find(item => item.matches(":focus, :focus-within")) ?? null;
  }

  /** Makes items of the links and buttons, and lets every item take the focus from a script. */
  prepare(): void {
    this.#own(MenuItems.#IMPLICIT)
      .filter(element => !element.parentElement?.closest(MenuItems.#ITEM))
      .forEach(element => element.setAttribute("role", "menuitem"));
    // A `<tp-button>` keeps its own `tabindex`
    this.#own(`${MenuItems.#ITEM}:not([tabindex], tp-button)`).forEach(item => item.setAttribute("tabindex", "-1"));
    // Without a type it would submit the form the menu is in
    this.#own(`button${MenuItems.#ITEM}:not([type])`).forEach(item => item.setAttribute("type", "button"));
  }

  /** The item a move lands on from the focused one, around the ends. */
  step(move: MenuMove): HTMLElement | undefined {
    const items = this.reachable;

    return items[MenuItems.#MOVES[move](items.findIndex(item => item === this.focused), items.length)];
  }

  /** The item whose text starts with what was typed. */
  match(query: string): HTMLElement | undefined {
    return TypeAhead.match(this.reachable, this.focused, query, item => (item.textContent ?? "").replace(/\s+/g, " ").trim());
  }

  /** The matches of `selector` in the menu that are not in a submenu. */
  #own(selector: string): HTMLElement[] {
    return [...this.#menu.querySelectorAll<HTMLElement>(selector)].filter(element => element.closest("tp-menu") === this.#menu);
  }
}
