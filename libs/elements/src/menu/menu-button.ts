import { uniqueId } from "@telperion/js-utils/unique-id";

/** The state of a menu on its button, for assistive technology: that it opens a menu, which one, and whether it is open. */
export class MenuButton {
  static readonly #ATTRIBUTES = ["aria-haspopup", "aria-expanded", "aria-controls"] as const;

  readonly #menu: HTMLElement;
  #button: HTMLElement | null = null;

  constructor(menu: HTMLElement) {
    this.#menu = menu;
  }

  /** The button that carries the state. */
  get element(): HTMLElement | null {
    return this.#button;
  }

  /** Moves the state to `button`, closed. */
  link(button: HTMLElement | null): void {
    if (button === this.#button) return;

    MenuButton.#ATTRIBUTES.forEach(name => this.#button?.removeAttribute(name));
    this.#button = button;
    MenuButton.mark(button, this.#menu, false);
  }

  static mark(button: HTMLElement | null, menu: HTMLElement, open: boolean): void {
    if (!button) return;

    const states = { "aria-haspopup": "menu", "aria-expanded": String(open), "aria-controls": MenuButton.idOf(menu) };

    MenuButton.#ATTRIBUTES.forEach(name => button.setAttribute(name, states[name]));
  }

  /** The id of an element, given to it when it has none. */
  static idOf(element: HTMLElement): string {
    element.id ||= uniqueId("tp-menu");

    return element.id;
  }
}
