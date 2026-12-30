/** What a {@link MenuOpenEvent} tells. */
export interface MenuOpenEventInit {
  /** The area the menu was opened for. */
  readonly context: HTMLElement | null;
  /** The button that opened it. */
  readonly button: HTMLElement | null;
}

/**
 * `tp-menu-open`: dispatched by `<tp-menu>` right before it shows, however it was opened. Cancel it with
 * `preventDefault()` to keep the menu closed; after a right click the browser's own menu shows instead.
 *
 * A menu for many rows learns here which row it is for:
 *
 * ```ts
 * menu.addEventListener('tp-menu-open', ({ context }) => rowId.next(context?.dataset['id']));
 * ```
 *
 * It does not bubble: a submenu's opening is not its parent's.
 */
export class MenuOpenEvent extends Event {
  /**
   * The element of the menu's `context` area it was opened for, whether by a right click on it or by a
   * button in it; `null` for a menu without one. A submenu has that of the menu it is in.
   */
  readonly context: HTMLElement | null;

  /** The button the menu was opened with; `null` for a right click. */
  readonly button: HTMLElement | null;

  constructor({ context, button }: MenuOpenEventInit) {
    super("tp-menu-open", { cancelable: true });

    this.context = context;
    this.button = button;
  }
}
