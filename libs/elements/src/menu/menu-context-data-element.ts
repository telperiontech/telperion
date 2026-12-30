import { html, LitElement } from "lit";
import type { TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { ObserveController } from "@telperion/lit-kit/observe-controller";
import { withSignals } from "@telperion/lit-kit/with-signals";
import { filter, fromEvent, map, merge, Observable, of, startWith, switchMap } from "rxjs";
import type { MenuOpenEvent } from "./menu-open-event";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * Shows a `data-*` value of the element a `<tp-menu>` was opened for, as plain text: the name of the
     * row in a menu that serves every row.
     *
     * The text is there before the menu shows, follows the attribute while it is open, and stays while it
     * hides. It counts for type-ahead, and `aria-labelledby` can name the menu after it.
     *
     * @example
     * ```html
     * <li class="row" data-title="Invoice">Invoice</li>
     *
     * <tp-menu context=".row">
     *   <button>Delete <tp-menu-context-data name="title"></tp-menu-context-data>…</button>
     * </tp-menu>
     * ```
     *
     * @attr name - Which value: `title` shows `data-title`.
     */
    "tp-menu-context-data": MenuContextDataElement;
  }
}

/**
 * `<tp-menu-context-data>` &mdash; shows the `data-<name>` value of the element its `<tp-menu>` was opened
 * for (`event.context` of `tp-menu-open`).
 */
export class MenuContextDataElement extends withSignals(LitElement) {
  /** Which value: `title` shows `data-title`. */
  @property({ reflect: true })
  name = "";

  /** The values of the element the menu was last opened for. */
  readonly #data = new ObserveController<Readonly<Record<string, string>>>(this, () => this.#contexts().pipe(switchMap(MenuContextDataElement.#dataOf)), {});

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  protected override render(): TemplateResult {
    return html`${this.#data.get()[`data-${this.name}`]}`;
  }

  /** The elements the menu opens for, with the one it is open for now. */
  #contexts(): Observable<HTMLElement> {
    const menu = this.closest("tp-menu")?.rootMenu;

    return merge(of(menu?.openContext), menu ? fromEvent<MenuOpenEvent>(menu, "tp-menu-open").pipe(map(event => event.context)) : of(null)).pipe(
      filter(context => !!context),
    );
  }

  /** The `data-*` attributes of an element, again whenever its attributes change. */
  static #dataOf(this: void, element: HTMLElement): Observable<Readonly<Record<string, string>>> {
    return new Observable<unknown>(changes => {
      const observer = new MutationObserver(records => changes.next(records));

      observer.observe(element, { attributes: true });

      return () => observer.disconnect();
    }).pipe(
      startWith(null),
      map(() => Object.fromEntries([...element.attributes].map(({ name, value }) => [name, value]))),
    );
  }
}

if (!customElements.get("tp-menu-context-data")) customElements.define("tp-menu-context-data", MenuContextDataElement);
