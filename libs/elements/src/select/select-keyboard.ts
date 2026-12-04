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
 * Keyboard model of `<tp-select>`, after the WAI-ARIA APG "select-only combobox" pattern: maps key
 * presses to intents and finds the option an intent lands on. Focus stays on the combobox; the
 * active option is pointed at through `aria-activedescendant`.
 */
export class SelectKeyboard {
  /** How long typed characters stay in the type-ahead query, in milliseconds. */
  static readonly TYPEAHEAD_TIMEOUT = 500;

  /**
   * The intent of a key press, or `null` when the select leaves the key alone.
   *
   * @param open   Whether the listbox is open.
   * @param typing Whether a type-ahead query is in progress (Space then extends it).
   */
  static intent(event: KeyboardEvent, open: boolean, typing: boolean): SelectKeyIntent | null {
    const { key, altKey, ctrlKey, metaKey } = event;

    if (ctrlKey || metaKey) return null;
    if (key.length === 1 && (key !== " " || typing)) return { kind: "type", char: key };

    return open ? SelectKeyboard.openIntent(key, altKey) : SelectKeyboard.closedIntent(key);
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

  private static closedIntent(key: string): SelectKeyIntent | null {
    switch (key) {
      case "Enter":
      case " ":
      case "ArrowDown":
      case "ArrowUp":
        return { kind: "open", to: "selected" };
      case "Home":
        return { kind: "open", to: "first" };
      case "End":
        return { kind: "open", to: "last" };
      default:
        return null;
    }
  }

  private static openIntent(key: string, altKey: boolean): SelectKeyIntent | null {
    switch (key) {
      case "ArrowDown":
        return altKey ? null : { kind: "move", to: "next" };
      case "ArrowUp":
        return altKey ? { kind: "pick-and-close" } : { kind: "move", to: "previous" };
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
}
