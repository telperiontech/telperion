import { TEXT_FIELD_SELECTOR } from "@telperion/dom-utils/element/text-field";
import type { ContextMenuRequest } from "@telperion/dom-utils/event/context-menu-events";
import "@telperion/dom-utils/event/context-menu-events";
import { filter, fromEvent, map, merge, type Observable, startWith, Subscription, withLatestFrom } from "rxjs";
import type { MenuElement } from "./menu-element";
import type { MenuRegion } from "./menu-regions";
import type { MenuFocus } from "./menu-request";

/** What a press found, for the click or the right click it ends. */
interface Press {
  /** The menus that were open; the press itself closes them. */
  readonly open: ReadonlySet<MenuElement>;
  readonly touch: boolean;
  /** Whether it was on selected text. Asked here, as a right click on macOS selects the word under it. */
  readonly onSelection: boolean;
}

/** A menu and the element it opens from. */
interface Found {
  readonly menu: MenuElement;
  readonly element: HTMLElement;
}

/**
 * Opens the menus of a document. One set of listeners serves all of them, so a closed menu costs nothing,
 * and where several fit (a row in a card, each with a menu) the innermost one opens.
 */
export class MenuHub {
  static readonly #hubs = new WeakMap<Document, MenuHub>();

  static readonly #NO_PRESS: Press = { open: new Set(), touch: false, onSelection: false };

  /** The arrow keys that open a menu from its button, and the item each goes to. */
  static readonly #ARROWS: Readonly<Record<string, MenuFocus>> = { ArrowDown: "first", ArrowUp: "last" };

  readonly #document: Document;
  readonly #menus = new Set<MenuElement>();
  #listening = Subscription.EMPTY;

  private constructor(document: Document) {
    this.#document = document;
  }

  static of(document: Document): MenuHub {
    const hub = MenuHub.#hubs.get(document) ?? new MenuHub(document);

    MenuHub.#hubs.set(document, hub);

    return hub;
  }

  add(menu: MenuElement): void {
    this.#menus.add(menu);

    if (this.#listening.closed) this.#listening = this.#openings().subscribe(open => open());
  }

  remove(menu: MenuElement): void {
    this.#menus.delete(menu);

    if (!this.#menus.size) this.#listening.unsubscribe();
  }

  #openings(): Observable<() => void> {
    const press$ = fromEvent<PointerEvent>(this.#document, "pointerdown", { capture: true }).pipe(
      map((event): Press => ({
        open: new Set([...this.#menus].filter(menu => menu.matches(":popover-open"))),
        touch: event.pointerType === "touch",
        onSelection: this.#isSelected(event),
      })),
      startWith(MenuHub.#NO_PRESS),
    );

    return merge(
      fromEvent<MouseEvent>(this.#document, "click", { capture: true }).pipe(
        withLatestFrom(press$),
        map(([click, press]) => () => this.#onClick(click, press)),
      ),
      fromEvent<KeyboardEvent>(this.#document, "keydown", { capture: true }).pipe(
        filter(event => event.key in MenuHub.#ARROWS && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey),
        map(event => () => this.#onArrow(event)),
      ),
      fromEvent<CustomEvent<ContextMenuRequest>>(this.#document, "tpcontextmenu").pipe(
        withLatestFrom(press$),
        map(([{ detail }, press]) => () => this.#onContextMenu(detail, press)),
      ),
    );
  }

  /** A click on a menu's button toggles the menu; the button of a submenu only opens it, except under a finger. */
  #onClick(click: MouseEvent, press: Press): void {
    const found = this.#button(click);

    if (!found) return;

    const { menu, element: button } = found;
    // `detail` counts the presses of a pointer: 0 for the keyboard and for `click()`
    const { open, touch } = click.detail > 0 ? { open: press.open.has(menu), touch: press.touch } : { open: menu.matches(":popover-open"), touch: false };

    if (open && (touch || !menu.parentMenu)) {
      menu.hidePopover();
    } else {
      menu.show({ button });
    }
  }

  #onArrow(event: KeyboardEvent): void {
    const found = this.#button(event);

    // In a menu the arrows move along the items
    if (!found || found.menu.parentMenu) return;

    event.preventDefault();
    found.menu.show({ button: found.element, focus: MenuHub.#ARROWS[event.key] });
  }

  #onContextMenu(request: ContextMenuRequest, press: Press): void {
    const { path, x, y } = request;
    const onMenu = path.some(target => this.#menus.has(target as MenuElement));
    const found = onMenu ? null : this.#innermost(menu => menu.regions.area(path));

    if (onMenu) request.prevent();
    if (!found || MenuHub.#isBrowsers(request, press)) return;

    found.menu.show({ context: found.element, place: { getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) } });

    // Not when a listener of `tp-menu-open` cancelled it
    if (found.menu.matches(":popover-open")) request.prevent();
  }

  /** Whether the browser's own menu is wanted: to paste or correct, to copy a selection, or with Shift, as Firefox has it. */
  static #isBrowsers({ event, source, path }: ContextMenuRequest, { onSelection }: Press): boolean {
    const inField = path.some(target => target instanceof Element && target.matches(TEXT_FIELD_SELECTOR));

    return inField || (source !== "keyboard" && (event.shiftKey || onSelection));
  }

  #isSelected({ clientX, clientY }: PointerEvent): boolean {
    const selection = this.#document.getSelection();
    const rects = selection?.rangeCount && !selection.isCollapsed ? [...selection.getRangeAt(0).getClientRects()] : [];

    return rects.some(({ left, right, top, bottom }) => clientX >= left && clientX <= right && clientY >= top && clientY <= bottom);
  }

  /** The menu whose enabled button an event came from. */
  #button(event: Event): Found | null {
    const path = event.composedPath();
    const found = this.#innermost(menu => menu.regions.button(path));

    return found?.element.matches(':disabled, [disabled], [aria-disabled="true"]') ? null : found;
  }

  #innermost(regionOf: (menu: MenuElement) => MenuRegion | null): Found | null {
    const [first] = [...this.#menus]
      .map(menu => ({ menu, region: regionOf(menu) }))
      .filter((found): found is { menu: MenuElement; region: MenuRegion } => found.region !== null)
      .sort((a, b) => a.region.depth - b.region.depth);

    return first ? { menu: first.menu, element: first.region.element } : null;
  }
}
