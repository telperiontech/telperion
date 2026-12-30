import { anchorPosition } from "@telperion/dom-utils/element/anchor-position/anchor-position";
import "@telperion/dom-utils/event/close-request-events";
import { fromAbortable } from "@telperion/rx-utils/from-abortable";
import { distinctUntilChanged, EMPTY, filter, fromEvent, map, merge, Observable, Subject, Subscription, switchMap, take, timer } from "rxjs";
import { AnchorFallbackController } from "../popover/anchor-fallback";
import { MenuButton } from "./menu-button";
import type { MenuElement } from "./menu-element";
import { type MenuIntent, MenuKeyboard } from "./menu-keyboard";
import { MenuItems } from "./menu-items";
import { MenuRegions } from "./menu-regions";
import type { MenuRequest } from "./menu-request";

/** Everything a menu does while it is open, from right before it shows until it hides. */
export class MenuSession {
  /** How long the pointer rests on an item before its submenu opens, in milliseconds. */
  static readonly #HOVER_DELAY = 120;

  /** How long a submenu stays after the focus went to another item, so the pointer can cross items on its way there. */
  static readonly #LEAVE_DELAY = 250;

  /** What each intent of the keyboard does. */
  static readonly #INTENTS: { readonly [K in MenuIntent["kind"]]: (session: MenuSession, intent: Extract<MenuIntent, { kind: K }>) => void } = {
    move: ({ menu }, { to }) => MenuSession.#focus(menu.items.step(to)),
    find: ({ menu }, { query }) => MenuSession.#focus(menu.items.match(query)),
    pick: (session, { target, close }) => session.#pick(target, close),
    enter: ({ menu }) => menu.submenuOf(menu.items.focused)?.show({ focus: "first" }),
    back: ({ menu }) => menu.parentMenu && menu.hidePopover(),
    close: ({ menu }) => menu.hidePopover(),
    leave: ({ menu }) => menu.rootMenu.hidePopover(),
  };

  readonly menu: MenuElement;
  readonly request: MenuRequest;
  readonly #open: Subscription;

  /** The menu shows now, as `showPopover()` of the element knows before the `toggle` event does. */
  readonly shown = new Subject<void>();

  /** The place of the item that last had the focus, for when that item goes. */
  #at = 0;

  constructor(menu: MenuElement, request: MenuRequest) {
    this.menu = menu;
    this.request = request;
    this.#prepare();
    this.#mark(true);
    this.#open = merge(
      this.#placed(),
      this.#shown(),
      this.#focusFollowed(),
      this.#contentFollowed(),
      this.#hovered(),
      fromEvent(menu, "tpcloserequest").pipe(map(() => () => menu.hidePopover())),
      MenuKeyboard.intents(menu).pipe(map(intent => () => (MenuSession.#INTENTS[intent.kind] as (session: MenuSession, intent: MenuIntent) => void)(this, intent))),
      menu.parentMenu ? this.#asSubmenu(menu.parentMenu) : this.#asRoot(),
    ).subscribe(act => act());
  }

  /** Ends with the menu about to hide: submenus first, then the focus goes back when it is still in here. */
  end(): void {
    this.#open.unsubscribe();
    this.menu.submenus.forEach(submenu => submenu.hidePopover());

    if (this.#hasFocus) this.request.returnTo?.focus({ preventScroll: true });

    this.#mark(false);
  }

  /** Makes the content a menu's: its items, and the ones that open a submenu. */
  #prepare(): void {
    this.menu.items.prepare();
    this.menu.submenus.forEach(submenu => submenu.linkButton());
  }

  /** The state on the elements around the menu, and its name. */
  #mark(open: boolean): void {
    const { menu, request: { button, context } } = this;

    MenuButton.mark(button, menu, open);

    if (menu.context !== null) context?.toggleAttribute("data-menu-open", open);
    if (button && !menu.hasAttribute("aria-label")) menu.nameAfter(open ? button : null);
  }

  /** Whether the focus is in the menu, or was on something in it that is gone. */
  get #hasFocus(): boolean {
    const root = this.menu.getRootNode() as Document | ShadowRoot;
    const active = root.activeElement ?? document.activeElement;

    return this.menu.contains(active) || (this.request.focus !== "none" && (active === null || active === document.body));
  }

  static #focus(item: HTMLElement | undefined): void {
    if (item) MenuItems.focus(item);
  }

  // -- Streams of what to do -------------------------------------------------

  #placed(): Observable<() => void> {
    const { menu, request: { place } } = this;
    const placement = AnchorFallbackController.placementOf(place instanceof Element ? menu : { dataset: MenuSession.#atPoint });

    return fromAbortable(signal => anchorPosition(menu, place, placement, { signal, shift: true })).pipe(
      map(({ x, y }) => () => {
        menu.style.setProperty("--tp-menu-x", `${x}px`);
        menu.style.setProperty("--tp-menu-y", `${y}px`);
      }),
    );
  }

  /** A menu at a point starts there, whatever `position` says about its button. */
  static readonly #atPoint = { pi: "start", ti: "start", pb: "top", tb: "top" };

  #shown(): Observable<() => void> {
    const { menu, request } = this;

    return merge(this.shown, fromEvent<ToggleEvent>(menu, "toggle").pipe(filter(event => event.newState === "open"))).pipe(
      take(1),
      filter(() => request.focus !== "none"),
      map(() => () => this.focus(request.focus === "last" ? "last" : "first")),
    );
  }

  /** Focuses the first or the last item, or the menu itself while it has none. */
  focus(to: "first" | "last"): void {
    MenuItems.focus(this.menu.items.step(to) ?? this.menu);
  }

  #focusFollowed(): Observable<() => void> {
    const { menu } = this;

    return fromEvent(menu, "focusin").pipe(
      map(() => menu.items.reachable.findIndex(item => item === menu.items.focused)),
      filter(at => at >= 0),
      map(at => () => (this.#at = at)),
    );
  }

  /** Items that come while the menu is open join it, and one takes the place of a focused one that goes. */
  #contentFollowed(): Observable<() => void> {
    const { menu } = this;

    return new Observable<unknown>(changes => {
      const observer = new MutationObserver(records => changes.next(records));

      observer.observe(menu, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden", "role"] });

      return () => observer.disconnect();
    }).pipe(map(() => () => {
      this.#prepare();

      if (!this.#hasFocus || menu.items.focused || menu.submenus.some(submenu => submenu.matches(":popover-open") && submenu.contains(document.activeElement))) return;

      const items = menu.items.reachable;

      MenuItems.focus(items[Math.min(this.#at, items.length - 1)] ?? menu);
    }));
  }

  /** The item under a moving pointer has the focus, and shows its submenu after a moment. */
  #hovered(): Observable<() => void> {
    const { menu } = this;
    const item$ = fromEvent<PointerEvent>(menu, "pointermove").pipe(
      filter(event => event.pointerType !== "touch"),
      map(event => MenuItems.from(event.composedPath())),
      map(item => (item?.closest("tp-menu") === menu && MenuItems.reachable(item) ? item : null)),
    );

    return merge(
      item$.pipe(
        filter(item => item !== null && item !== menu.items.focused),
        map(item => () => MenuSession.#focus(item ?? undefined)),
      ),
      item$.pipe(
        distinctUntilChanged(),
        switchMap(item => {
          const submenu = menu.submenuOf(item);

          return submenu ? timer(MenuSession.#HOVER_DELAY).pipe(map(() => () => submenu.open || submenu.show({ focus: "none" }))) : EMPTY;
        }),
      ),
    );
  }

  /** What closes the whole tree of menus: a press or the focus elsewhere, a choice, and scrolling away from a point. */
  #asRoot(): Observable<() => void> {
    const { menu, request: { place } } = this;
    const outside = (event: Event): boolean => !event.composedPath().includes(menu);
    const close = (): void => menu.hidePopover();

    return merge(
      fromEvent(document, "pointerdown", { capture: true }).pipe(filter(outside), map(() => close)),
      fromEvent(menu, "focusout").pipe(
        // The new focus is known only after the event; leaving the window keeps the old one
        switchMap(() => timer(0)),
        filter(() => !this.#hasFocus && document.activeElement !== document.body),
        map(() => close),
      ),
      place instanceof Element ? EMPTY : fromEvent(document, "scroll", { capture: true }).pipe(filter(outside), map(() => close)),
      // Before the item's own listeners: a dialog they open finds the focus on the menu's button
      fromEvent<MouseEvent>(menu, "click", { capture: true }).pipe(map(event => () => this.#choose(event))),
    );
  }

  /** What closes a submenu alone: the focus on another item of its parent, or a tap on what shows of the parent. */
  #asSubmenu(parent: MenuElement): Observable<() => void> {
    const { menu, request: { button } } = this;
    const close = (): void => menu.hidePopover();

    return merge(
      fromEvent(parent, "focusin").pipe(
        switchMap(event => (event.composedPath().some(target => target === menu || target === button) ? EMPTY : timer(MenuSession.#LEAVE_DELAY))),
        map(() => close),
      ),
      fromEvent<PointerEvent>(document, "pointerdown", { capture: true }).pipe(
        filter(event => event.pointerType === "touch" && !event.composedPath().includes(menu)),
        switchMap(() => fromEvent(document, "click", { capture: true }).pipe(take(1))),
        map(click => () => {
          click.preventDefault();
          click.stopImmediatePropagation();
          close();
        }),
      ),
    );
  }

  // -- Choosing --------------------------------------------------------------

  /** A click on an item closes the menus, unless the item is there to be used again or opens a submenu. */
  #choose(click: MouseEvent): void {
    const item = MenuItems.from(click.composedPath());

    if (item?.getAttribute("aria-disabled") === "true") {
      click.preventDefault();
      click.stopImmediatePropagation();
    } else if (item && !item.matches('[role="menuitemcheckbox"], [data-keep-open], [aria-haspopup="menu"]')) {
      this.menu.hidePopover();
    }
  }

  /** Clicks what has the focus, as a key does on a native button; `Enter` also closes on a checkbox. */
  #pick(target: HTMLElement, close: boolean): void {
    const item = MenuItems.from(MenuRegions.path(target));

    if (!item) return;

    target.click();

    if (close && item.matches('[role="menuitemcheckbox"]:not([data-keep-open], [aria-disabled="true"])')) this.menu.rootMenu.hidePopover();
  }
}
