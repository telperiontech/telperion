import { property } from "lit/decorators.js";
import { AnchoredPopoverElement } from "../popover/anchored-popover-element";
import type { ParsedPosition } from "../popover/position";
import { MenuButton } from "./menu-button";
import { MenuHub } from "./menu-hub";
import { MenuItems } from "./menu-items";
import { MenuOpenEvent } from "./menu-open-event";
import { MenuRegions } from "./menu-regions";
import type { MenuRequest } from "./menu-request";
import { MenuSession } from "./menu-session";
import { MenuStyles } from "./menu-styles";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A list of choices that opens from a button, from a right click, or from both, with the keyboard,
     * focus and screen reader behaviour of a menu. It has no look of its own: style it, and its items
     * with `:focus`, in the app.
     *
     * Links, `<button>`s and `<tp-button>`s in it are its items by themselves; any other element is one
     * with `role="menuitem"`. Choosing one closes the menu, before the item's own `click` listeners run.
     *
     * @example From a button
     * ```html
     * <button id="more">More</button>
     * <tp-menu target="#more">
     *   <a href="/settings">Settings</a>
     *   <button>Rename…</button>
     *   <hr />
     *   <button disabled>Archive</button>
     * </tp-menu>
     * ```
     *
     * @example One menu for every row, by right click and from the row's button
     * ```html
     * <li class="row" data-title="Invoice">Invoice <button class="more" aria-haspopup="menu">More</button></li>
     *
     * <tp-menu context=".row" target=".more">
     *   <button>Delete <tp-menu-context-data name="title"></tp-menu-context-data>…</button>
     * </tp-menu>
     * ```
     *
     * @attr target - CSS selector of the button that opens the menu, in the menu's own tree. When the match is no
     *   button, the first button in it is. Without `target` and `context`, the parent element is taken.
     * @attr context - The area whose right click (menu key, Shift+F10, long press) opens the menu at the pointer: a
     *   CSS selector, or empty for the parent element. Without `target`, only that opens it.
     * @attr position - Placement next to the button, in the `<tp-popover>` syntax. Defaults to
     *   `start to start / top to bottom`, and to `end / top to top` for a submenu.
     * @attr open - Boolean. Whether the menu is shown. Reflected, and follows however it opens or closes.
     *
     * @fires tp-menu-open - {@link MenuOpenEvent} right before the menu shows, with the `context` element and the
     *   `button` it opens for. Cancelable: the menu then stays closed.
     */
    "tp-menu": MenuElement;
  }

  interface HTMLElementEventMap {
    "tp-menu-open": MenuOpenEvent;
  }
}

/**
 * `<tp-menu>` &mdash; a list of choices opened from a button (`target`), by a right click on an area
 * (`context`), or both. Its links and buttons are the items; a `<tp-menu>` inside it is a submenu.
 */
export class MenuElement extends AnchoredPopoverElement {
  /**
   * The area whose context menu this is: a CSS selector, looked up when the event comes, or empty for the
   * parent element. `null` for none.
   */
  @property({ reflect: true })
  context: string | null = null;

  /** @internal */
  readonly items = new MenuItems(this);

  /** @internal */
  readonly regions = new MenuRegions(this);

  readonly #button = new MenuButton(this);

  /** What the menu was asked to open for, until it does. */
  #request: MenuRequest | null = null;

  /** What it does while open. */
  #session: MenuSession | null = null;

  /** Whether the menu got its name from its button. */
  #named = false;

  /** The `context` element the menu is open for; a submenu has that of its parent. `null` while closed. */
  get openContext(): HTMLElement | null {
    return this.#session?.request.context ?? null;
  }

  /** The menu this one is a submenu of. */
  get parentMenu(): MenuElement | null {
    return this.parentElement?.closest("tp-menu") ?? null;
  }

  /** The outermost menu around this one, or itself. */
  get rootMenu(): MenuElement {
    return this.parentMenu?.rootMenu ?? this;
  }

  /** @internal The submenus directly in this one. */
  get submenus(): MenuElement[] {
    return [...this.querySelectorAll("tp-menu")].filter(menu => menu.parentMenu === this);
  }

  // Not `auto`: that one closes on the release of the very press that opened it, on macOS and under a finger
  protected override get popoverMode(): "manual" {
    return "manual";
  }

  protected override get defaultPosition(): ParsedPosition {
    return this.parentMenu
      ? { popInline: "start", targetInline: "end", popBlock: "top", targetBlock: "top" }
      : { popInline: "start", targetInline: "start", popBlock: "top", targetBlock: "bottom" };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("role", this.getAttribute("role") ?? "menu");
    this.tabIndex = -1;
    this.addEventListener("beforetoggle", this.#onBeforeToggle);
    MenuStyles.adopt(this.getRootNode());
    MenuHub.of(this.ownerDocument).add(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("beforetoggle", this.#onBeforeToggle);
    MenuHub.of(this.ownerDocument).remove(this);
    this.#end();
    this.#button.link(null);
  }

  protected override updated(changed: Map<string, unknown>): void {
    this.linkButton();

    if (changed.has("context")) MenuStyles.adoptArea(this.getRootNode(), this.context);

    super.updated(changed);
  }

  /** @internal Puts the menu's state on its button, as the page is now. */
  linkButton(): void {
    this.#button.link(this.regions.currentButton);
  }

  /** @internal Opens the menu as asked; one that is open already only takes the focus, or moves to the new place. */
  show(asked: Partial<MenuRequest>): void {
    const request = this.#complete(asked);

    if (this.#session && request.button && request.button === this.#session.request.button) {
      this.#session.focus(request.focus === "last" ? "last" : "first");

      return;
    }

    this.hidePopover();
    this.#request = request;
    this.showPopover();
  }

  /** Shows the menu, with the focus in it at once: the next key may come before the `toggle` event does. */
  override showPopover(...options: Parameters<HTMLElement["showPopover"]>): void {
    super.showPopover(...options);
    this.#session?.shown.next();
  }

  /** @internal The submenu an item opens. */
  submenuOf(item: HTMLElement | null): MenuElement | null {
    return this.submenus.find(menu => item !== null && menu.regions.currentButton === item) ?? null;
  }

  /** @internal Names the menu after `button` while it is open, unless the app names it. */
  nameAfter(button: HTMLElement | null): void {
    if (button && !this.hasAttribute("aria-labelledby")) {
      this.setAttribute("aria-labelledby", MenuButton.idOf(button));
      this.#named = true;
    } else if (!button && this.#named) {
      this.removeAttribute("aria-labelledby");
      this.#named = false;
    }
  }

  /** The whole request: also for `open`, `showPopover()` and a `popovertarget` button, which ask for nothing. */
  #complete(asked: Partial<MenuRequest>): MenuRequest {
    const button = asked.button ?? (asked.place ? null : this.regions.currentButton);

    return {
      button,
      place: asked.place ?? button ?? this.parentAnchor ?? this,
      context: asked.context ?? this.regions.area(MenuRegions.path(button))?.element ?? this.parentMenu?.openContext ?? null,
      focus: asked.focus ?? "first",
      returnTo: button ?? MenuElement.#activeElement(this.ownerDocument),
    };
  }

  /** The element with the focus, also inside shadow roots. */
  static #activeElement(root: DocumentOrShadowRoot): HTMLElement | null {
    const active = root.activeElement as HTMLElement | null;

    return (active?.shadowRoot && MenuElement.#activeElement(active.shadowRoot)) ?? active;
  }

  #onBeforeToggle = (event: ToggleEvent): void => {
    if (event.target !== this) return;

    if (event.newState === "open") {
      this.#start(event);
    } else {
      this.#end();
    }
  };

  #start(event: ToggleEvent): void {
    const request = this.#request ?? this.#complete({});
    const opening = new MenuOpenEvent(request);

    this.#request = null;
    this.dispatchEvent(opening);

    if (opening.defaultPrevented) {
      event.preventDefault();
    } else {
      this.#session = new MenuSession(this, request);
    }
  }

  #end(): void {
    const session = this.#session;

    this.#session = null;
    session?.end();
  }
}

if (!customElements.get("tp-menu")) customElements.define("tp-menu", MenuElement);
