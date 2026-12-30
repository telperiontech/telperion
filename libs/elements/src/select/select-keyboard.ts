import type { LogicalAxis } from "@telperion/dom-utils/event/logical-axes";

import { arrowAlong } from "../utils/arrow-keys";
import { TypeAhead } from "../utils/type-ahead";
import type { OptionElement } from "./option.element";

/** Which option an open or move lands on. */
export type SelectKeyTarget = "selected" | "first" | "last" | "next" | "previous";

/** What a key press on the `<tp-select>` combobox asks for. */
export type SelectKeyIntent =
  | { readonly kind: "open"; readonly to: SelectKeyTarget }
  | { readonly kind: "move"; readonly to: SelectKeyTarget }
  | { readonly kind: "pick" }
  | { readonly kind: "pick-and-close" }
  | { readonly kind: "close" }
  | { readonly kind: "type"; readonly char: string };

/**
 * Keyboard model of `<tp-select>` and `<tp-fan>`, after the WAI-ARIA APG "select-only combobox"
 * pattern: maps key presses to intents and finds the option an intent lands on. Focus stays on the
 * combobox (or the custom control); the active option is pointed at through `aria-activedescendant`.
 * `Tab` is left to the browser: the element closes its listbox when the focus leaves it.
 *
 * The arrow keys work along the logical axis the options run on: on the `block` axis of horizontal
 * text `ArrowDown` moves toward the end and `ArrowUp` toward the start, on the `inline` axis
 * `ArrowRight` and `ArrowLeft` do (swapped in right-to-left text), and vertical writing modes turn
 * them as the text turns. Arrows across the axis are left alone.
 */
export class SelectKeyboard {
  /** How long typed characters stay in the type-ahead query, in milliseconds. */
  static readonly TYPEAHEAD_TIMEOUT = TypeAhead.TIMEOUT;

  /**
   * The intent of a key press, or `null` when the element leaves the key alone.
   *
   * @param open    Whether the listbox is open.
   * @param typing  Whether a type-ahead query is in progress (Space then extends it).
   * @param axis    The logical axis the options run along.
   * @param element The element whose writing mode and direction turn the arrow keys.
   */
  static intent(event: KeyboardEvent, open: boolean, typing: boolean, axis: LogicalAxis, element: Element): SelectKeyIntent | null {
    const { key, altKey, ctrlKey, metaKey } = event;

    if (ctrlKey || metaKey) return null;
    if (key.length === 1 && (key !== " " || typing)) return { kind: "type", char: key };

    const along = arrowAlong(key, axis, element);

    return open ? SelectKeyboard.openIntent(key, altKey, along) : SelectKeyboard.closedIntent(key, along);
  }

  /** The option `to` lands on among `options`, from the `active` one. */
  static step(options: readonly OptionElement[], active: OptionElement | null, to: SelectKeyTarget): OptionElement | undefined {
    const index = active ? options.indexOf(active) : -1;

    switch (to) {
      case "first": return options[0];
      case "last": return options.at(-1);
      case "next": return options[Math.min(index + 1, options.length - 1)];
      case "previous": return index < 0 ? options.at(-1) : options[Math.max(index - 1, 0)];
      case "selected": return options.find(option => option.hasAttribute("selected")) ?? options[0];
    }
  }

  /** The option a type-ahead `query` lands on, from the `active` one on; see {@link TypeAhead.match}. */
  static match(options: readonly OptionElement[], active: OptionElement | null, query: string): OptionElement | undefined {
    return TypeAhead.match(options, active, query, option => option.label);
  }

  /**
   * Whether a key pressed in a text field (a search input in a custom control or popover) types
   * into it, so the element leaves it alone: characters, `Space`, `Home` / `End`, and `Enter`
   * while the listbox is closed (it may submit a form). The arrows, `Escape` and an `Enter` that picks
   * stay the element's.
   */
  static typesIntoField(event: KeyboardEvent, open: boolean): boolean {
    const { key } = event;

    return key.length === 1 || key === "Home" || key === "End" || (key === "Enter" && !open);
  }

  private static closedIntent(key: string, along: number): SelectKeyIntent | null {
    if (along) return { kind: "open", to: "selected" };

    switch (key) {
      case "Enter":
      case " ":
        return { kind: "open", to: "selected" };
      case "Home":
        return { kind: "open", to: "first" };
      case "End":
        return { kind: "open", to: "last" };
      default:
        return null;
    }
  }

  /** `Alt` with the arrow toward the start picks and closes; `Alt` with the one toward the end does nothing. */
  private static openIntent(key: string, altKey: boolean, along: number): SelectKeyIntent | null {
    if (along) return SelectKeyboard.arrowIntent(altKey, along);

    switch (key) {
      case "Home":
        return { kind: "move", to: "first" };
      case "End":
        return { kind: "move", to: "last" };
      case "Enter":
      case " ":
        return { kind: "pick" };
      case "Escape":
        return { kind: "close" };
      default:
        return null;
    }
  }

  private static arrowIntent(altKey: boolean, along: number): SelectKeyIntent | null {
    if (!altKey) return { kind: "move", to: along < 0 ? "previous" : "next" };

    return along < 0 ? { kind: "pick-and-close" } : null;
  }
}
