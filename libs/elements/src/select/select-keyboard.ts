import { type LogicalAxis, LogicalAxes } from "@telperion/dom-utils/event/logical-axes";

import type { OptionElement } from "./option.element";

/** Which option an open or move lands on. */
export type SelectKeyTarget = "selected" | "first" | "last" | "next" | "previous";

/** What a key press on the `<tp-select>` combobox asks for. */
export type SelectKeyIntent =
  | { readonly kind: "open"; readonly to: SelectKeyTarget }
  | { readonly kind: "move"; readonly to: SelectKeyTarget }
  | { readonly kind: "pick" }
  | { readonly kind: "pick-and-close" }
  | { readonly kind: "close"; readonly refocus: boolean }
  | { readonly kind: "type"; readonly char: string };

/**
 * Keyboard model of `<tp-select>` and `<tp-fan>`, after the WAI-ARIA APG "select-only combobox"
 * pattern: maps key presses to intents and finds the option an intent lands on. Focus stays on the
 * combobox; the active option is pointed at through `aria-activedescendant`.
 *
 * The arrow keys work along the logical axis the options run on: on the `block` axis of horizontal
 * text `ArrowDown` moves toward the end and `ArrowUp` toward the start, on the `inline` axis
 * `ArrowRight` and `ArrowLeft` do (swapped in right-to-left text), and vertical writing modes turn
 * them as the text turns. Arrows across the axis are left alone.
 */
export class SelectKeyboard {
  /** How long typed characters stay in the type-ahead query, in milliseconds. */
  static readonly TYPEAHEAD_TIMEOUT = 500;

  /** The physical direction of each arrow key: `x` to the right, `y` down. */
  static readonly #ARROWS: Readonly<Record<string, readonly [number, number]>> = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowDown: [0, 1],
    ArrowUp: [0, -1],
  };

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

    const along = SelectKeyboard.#along(key, axis, element);

    return open ? SelectKeyboard.openIntent(key, altKey, along) : SelectKeyboard.closedIntent(key, along);
  }

  /** Where an arrow `key` points on `axis`: `-1` toward the start, `1` toward the end, `0` across it or no arrow. */
  static #along(key: string, axis: LogicalAxis, element: Element): number {
    const [x, y] = SelectKeyboard.#ARROWS[key] ?? [0, 0];

    return Math.sign(LogicalAxes.of(element, x, y)[axis]);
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

  /**
   * The option a type-ahead `query` lands on: the next one, from the `active` one on and wrapping
   * around, whose label starts with the query. Typing one character again and again cycles through
   * the options that start with it.
   */
  static match(options: readonly OptionElement[], active: OptionElement | null, query: string): OptionElement | undefined {
    const lower = query.toLowerCase();
    const repeated = [...lower].every(char => char === lower[0]);
    const index = active ? options.indexOf(active) : -1;
    const start = repeated ? index + 1 : Math.max(index, 0);
    const ordered = [...options.slice(start), ...options.slice(0, start)];
    const label = (option: OptionElement) => (option.textContent ?? "").trim().toLowerCase();

    return ordered.find(option => label(option).startsWith(lower))
      ?? (repeated ? ordered.find(option => label(option).startsWith(lower[0]!)) : undefined);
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
        return { kind: "close", refocus: true };
      case "Tab":
        return { kind: "close", refocus: false };
      default:
        return null;
    }
  }

  private static arrowIntent(altKey: boolean, along: number): SelectKeyIntent | null {
    if (!altKey) return { kind: "move", to: along < 0 ? "previous" : "next" };

    return along < 0 ? { kind: "pick-and-close" } : null;
  }
}
