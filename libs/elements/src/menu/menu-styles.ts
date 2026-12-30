import { css, unsafeCSS } from "lit";
import { adoptStyles } from "@telperion/dom-utils/style/adopt-styles";

/** Keeps the link preview and the text selection of iOS away from a long press on `areas`. */
const longPressable = (areas: string) => css`
  @layer base {
    @supports (-webkit-touch-callout: none) {
      ${unsafeCSS(areas)} {
        -webkit-touch-callout: none;
        -webkit-user-select: none;
      }
    }
  }
`;

/**
 * Where a menu is, and that it fits the screen; the look is the app's. In the base layer, so classes and
 * plain rules win, e.g. to show it as a sheet at the bottom of a phone.
 */
const placement = css`
  @layer base {
    tp-menu {
      box-sizing: border-box;
      inset: auto;
      top: var(--tp-menu-y, 0);
      left: var(--tp-menu-x, 0);
      max-block-size: calc(100dvh - 1rem);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }
`;

/** The document styles of `<tp-menu>`, which renders into the light DOM. */
export class MenuStyles {
  static readonly #shared = [placement, longPressable(':has(> tp-menu[context=""])')];

  /** One sheet per selector, however many menus use it. */
  static readonly #areas = new Map<string, ReturnType<typeof css>>();

  /** Adopts the styles into the tree the menu is in. */
  static adopt(root: Node): void {
    adoptStyles(root, ...MenuStyles.#shared);
  }

  /** Prepares the context areas of `selector` for a long press. */
  static adoptArea(root: Node, selector: string | null): void {
    if (!selector) return;

    const sheet = MenuStyles.#areas.get(selector) ?? longPressable(`:is(${selector})`);

    MenuStyles.#areas.set(selector, sheet);
    adoptStyles(root, sheet);
  }
}
