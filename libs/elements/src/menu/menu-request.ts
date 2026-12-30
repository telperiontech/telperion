import type { VirtualAnchor } from "@telperion/dom-utils/element/anchor-position/anchor-position";

/** Which item has the focus once a menu shows; `none` leaves the focus where it is (a submenu opened by hovering). */
export type MenuFocus = "first" | "last" | "none";

/** One way to open a menu, brought to the same shape whoever asked for it: a button, a right click, or code. */
export interface MenuRequest {
  /** What the menu is placed next to: a button, or the point of a right click. */
  readonly place: Element | VirtualAnchor;
  readonly button: HTMLElement | null;
  readonly context: HTMLElement | null;
  readonly focus: MenuFocus;
  /** Where the focus goes back to. */
  readonly returnTo: HTMLElement | null;
}
