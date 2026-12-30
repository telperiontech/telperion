import { FOCUSABLE_SELECTOR } from '@telperion/dom-utils/element/focusable';

/** The rows of a list element: the elements in it with a `data-notice`, whose value is the notice's id */
export class NoticeRows {
  static readonly #ROW = '[data-notice]';

  constructor(private readonly list: HTMLElement) {}

  /** The id of the notice an element belongs to; `null` for none */
  idAt(element: Element | null): number | null {
    const row = element?.closest(NoticeRows.#ROW);

    return row && this.list.contains(row) ? Number(row.getAttribute('data-notice')) : null;
  }

  /** The id of the notice the focus is in */
  focused(): number | null {
    return this.idAt(this.#active());
  }

  blur(): void {
    (this.#active() as HTMLElement | null)?.blur();
  }

  none(): boolean {
    return this.list.querySelector(NoticeRows.#ROW) === null;
  }

  /** What takes the focus when the row it is in goes: the next of the rows that stay, or else the one before it */
  heir(leaving: number, staying: ReadonlySet<number>): HTMLElement | undefined {
    const rows = [...this.list.querySelectorAll<HTMLElement>(NoticeRows.#ROW)];
    const at = rows.findIndex(row => this.idAt(row) === leaving);

    return [...rows.slice(at + 1), ...rows.slice(0, at).reverse()]
      .filter(row => staying.has(this.idAt(row)!))
      .map(row => [...row.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].find(control => control.tabIndex >= 0 && !control.matches(':disabled')))
      .find(Boolean);
  }

  #active(): Element | null {
    return (this.list.getRootNode() as Document | ShadowRoot).activeElement;
  }
}
