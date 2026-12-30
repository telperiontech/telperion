import { TEXT_FIELD_SELECTOR } from "@telperion/dom-utils/element/text-field";
import { filter, fromEvent, map, merge, type Observable, scan, share, tap } from "rxjs";
import { arrowAlong } from "../utils/arrow-keys";
import { TypeAhead } from "../utils/type-ahead";
import type { MenuMove } from "./menu-items";

/** What a key pressed in an open menu asks for. */
export type MenuIntent =
  | { readonly kind: "move"; readonly to: MenuMove }
  | { readonly kind: "find"; readonly query: string }
  | { readonly kind: "pick"; readonly target: HTMLElement; readonly close: boolean }
  | { readonly kind: "enter" | "back" | "close" | "leave" };

/** Letters typed one after the other, and when the last one came. */
interface Typed {
  readonly query: string;
  readonly at: number;
}

/**
 * The keys of an open menu, after the menu pattern of the WAI-ARIA Authoring Practices. Up and down run
 * along the items; the arrow toward the inline end goes into a submenu, the other one back out.
 */
export class MenuKeyboard {
  static readonly #KEYS: Readonly<Record<string, (event: KeyboardEvent) => MenuIntent>> = {
    Home: () => ({ kind: "move", to: "first" }),
    End: () => ({ kind: "move", to: "last" }),
    Enter: event => ({ kind: "pick", target: event.composedPath()[0] as HTMLElement, close: true }),
    " ": event => ({ kind: "pick", target: event.composedPath()[0] as HTMLElement, close: false }),
    Escape: () => ({ kind: "close" }),
    Tab: () => ({ kind: "leave" }),
  };

  static readonly #INLINE: Readonly<Record<number, MenuIntent>> = { 1: { kind: "enter" }, [-1]: { kind: "back" } };
  static readonly #BLOCK: Readonly<Record<number, MenuIntent>> = { 1: { kind: "move", to: "next" }, [-1]: { kind: "move", to: "previous" } };

  /** The intents of the keys pressed in `menu`, not in its submenus; a key with an intent does nothing else. */
  static intents(menu: HTMLElement): Observable<MenuIntent> {
    const own = (type: string) => fromEvent<KeyboardEvent>(menu, type, { capture: true }).pipe(
      filter(event => (event.target as Element).closest("tp-menu") === menu),
    );
    const keys = own("keydown").pipe(filter(event => !MenuKeyboard.#isLeftAlone(event)), share());
    const typed = keys.pipe(
      scan<KeyboardEvent, Typed & { event: KeyboardEvent | null }>((last, event) => ({ ...MenuKeyboard.#type(last, event), event }), { query: "", at: -Infinity, event: null }),
    );

    return merge(
      typed.pipe(
        map(({ event, query }) => ({ event, intent: event && MenuKeyboard.#intent(event, query, menu) })),
        // Tab still moves on, from the button the focus is back on by then
        tap(({ event, intent }) => intent && intent.kind !== "leave" && event?.preventDefault()),
        map(({ intent }) => intent),
        filter(intent => intent !== null),
      ),
      // Firefox clicks a button on the release of Space, whatever became of the press
      own("keyup").pipe(filter(event => event.key === " "), tap(event => event.preventDefault()), filter(() => false), map(() => ({ kind: "close" }) as const)),
    );
  }

  static #intent(event: KeyboardEvent, query: string, menu: HTMLElement): MenuIntent | null {
    return (query ? { kind: "find", query } as const : null)
      ?? MenuKeyboard.#KEYS[event.key]?.(event)
      ?? MenuKeyboard.#BLOCK[arrowAlong(event.key, "block", menu)]
      ?? MenuKeyboard.#INLINE[arrowAlong(event.key, "inline", menu)]
      ?? null;
  }

  /** The letters typed so far; `Space` is one of them only after another. Any other key starts over. */
  static #type({ query, at }: Typed, { key, timeStamp }: KeyboardEvent): Typed {
    const before = timeStamp - at < TypeAhead.TIMEOUT ? query : "";
    const letter = key.length === 1 && (key !== " " || before !== "");

    return { query: letter ? before + key : "", at: timeStamp };
  }

  /** Shortcuts, e.g. Ctrl+Enter on a link, and keys typed into a field. */
  static #isLeftAlone(event: KeyboardEvent): boolean {
    return event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).matches(TEXT_FIELD_SELECTOR);
  }
}
