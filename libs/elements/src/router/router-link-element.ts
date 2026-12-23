import { css, html, type PropertyValues } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { computed } from "@lit-labs/signals";
import type { History } from "history";
import { compact } from '@telperion/js-utils/array/compact';
import { SignalLitElement } from "@telperion/lit-kit/signal-lit-element";
import { signalProperty } from "@telperion/lit-kit/signal-property";
import { locationOf } from "./history";
import { HISTORY, HISTORY_TYPE, HistoryManaged } from "./history-managed";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A navigation link element for client-side routing.
     * A real `<a href>` wraps its content; a plain click navigates without a full page reload.
     * The `to` attribute specifies the navigation target (absolute, relative, or 'back'/'forward').
     * The `active` attribute reflects whether the link matches the current route.
     * The `history` attribute specifies which history instance to use.
     */
    "tp-router-link": RouterLinkElement;
  }
}

/** Navigation symbols for browser history operations */
type LinkSymbol = 'back' | 'forward';
/** Absolute path starting with / */
type AbsolutePath = '/' | `/${string}`;
/** Relative path starting with ./ or ../ */
type RelativePath = './' | `./${string}` | `../${string}`;
/** Union of all supported link types */
type LinkType = LinkSymbol | AbsolutePath | RelativePath;

/**
 * A custom element that provides navigation links for client-side routing.
 *
 * The content is slotted into a real `<a href>` in a small shadow root, so it is a native link: in
 * the tab order, followed with `Enter`, announced as a link, with its URL in the status bar. A plain
 * click navigates through the history without a page load; a click with a modifier key, a middle
 * click and the context menu are left to the browser (new tab, copy the address, &hellip;). A `click`
 * listener that calls `preventDefault()` before the event reaches the link stops the navigation.
 *
 * It supports absolute paths, paths relative to the current location, and special symbols ('back',
 * 'forward') for browser history navigation. Those two, and every link of a `memory` history, have
 * no URL a new tab could open: they have no `href`, but take the focus and follow `Enter` all the same.
 *
 * The anchor takes no look of its own: it inherits the host's color, decoration and layout.
 *
 * The `active` attribute automatically reflects whether the link's path
 * matches the current route, useful for styling active navigation items.
 *
 * @csspart link - The `<a>` that wraps the content.
 *
 * @example
 * ```html
 * <!-- Absolute path -->
 * <tp-router-link to="/about">About</tp-router-link>
 *
 * <!-- Relative path -->
 * <tp-router-link to="./details">Details</tp-router-link>
 * <tp-router-link to="../users">Back to Users</tp-router-link>
 *
 * <!-- History navigation -->
 * <tp-router-link to="back">← Back</tp-router-link>
 * <tp-router-link to="forward">Forward →</tp-router-link>
 * ```
 */
export class RouterLinkElement extends HistoryManaged(SignalLitElement) {
  /** Injects global styles for tp-router-link elements to show pointer cursor */
  private static readonly GLOBAL_STYLE = css`
    tp-router-link {
      cursor: pointer;
    }
  `;

  static {
    adoptDocumentStyles(this.GLOBAL_STYLE);
  }

  /**
   * The navigation target. Can be:
   * - Absolute path: `/users`, `/about`
   * - Relative path: `./details`, `../users`
   * - History symbol: `back`, `forward`
   *
   * @attr to
   */
  @signalProperty({ type: String })
  to: LinkType | null = null;

  /**
   * Reflects whether this link matches the current route.
   * Automatically updated when the route changes.
   *
   * @attr active
   * @readonly
   */
  @property({ type: Boolean, reflect: true })
  active = false;

  /**
   * The anchor fills the host and lays the content out as the host would. Its `::before` stretches over
   * the host's padding, behind the content, so a click anywhere on the host lands on the link.
   */
  static override styles = css`
    :host {
      position: relative;
      isolation: isolate;
    }

    a {
      display: inherit;
      flex: 1 1 auto;
      align-self: stretch;
      min-width: 0;
      flex-direction: inherit;
      flex-wrap: inherit;
      grid-template: inherit;
      align-items: inherit;
      align-content: inherit;
      justify-items: inherit;
      justify-content: inherit;
      gap: inherit;
      overflow: inherit;
      text-overflow: inherit;
      color: inherit;
      cursor: inherit;
      text-decoration: inherit;
    }

    a::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: -1;
    }
  `;

  /** What the history symbols do; every other target is a path to push. */
  static readonly #steps: Partial<Record<string, (history: History) => void>> = {
    back: history => history.back(),
    forward: history => history.forward(),
  };

  /** The path `to` leads to from `pathname`: resolved when it is relative, with its own query and hash kept. */
  static #resolve(to: string, pathname: string): string {
    const [, path, suffix] = /^([^?#]*)(.*)$/s.exec(to)!;

    return (path.startsWith('.') ? RouterLinkElement.#join(pathname, path) : `/${path}`.replace(/\/+/g, '/')) + suffix;
  }

  /** Appends the segments of `relative` to `pathname`; `..` goes one level up. */
  static #join(pathname: string, relative: string): string {
    const segments = compact(relative.split('/')).filter(segment => segment !== '.').reduce(
      (parents, segment) => segment === '..' ? parents.slice(0, -1) : [...parents, segment],
      compact(pathname.split('/')),
    );

    return `/${segments.join('/')}`;
  }

  /** The path of `target`, spelled as the browser spells it (`/café` and `/caf%C3%A9` are the same). */
  static #pathnameOf(target: string): string {
    return new URL(`http://localhost${target}`).pathname;
  }

  /** Where the link leads from the current location, as a path; `null` for a history symbol. */
  #path = computed(() => {
    const to = this.to || '/';

    return to in RouterLinkElement.#steps ? null : RouterLinkElement.#resolve(to, locationOf(this[HISTORY].get()).pathname);
  });
  /** The URL of the link, for the browser; none when a new tab could not open it. */
  #href = computed(() => {
    const path = this.#path.get();
    const inMemory = this[HISTORY_TYPE].get()?.startsWith('memory');

    return path === null || inMemory ? undefined : this[HISTORY].get().createHref(path);
  });
  /** Whether the target matches the current location */
  #matches = computed(() => {
    const path = this.#path.get();

    return path !== null
      && RouterLinkElement.#pathnameOf(path) === RouterLinkElement.#pathnameOf(locationOf(this[HISTORY].get()).pathname);
  });

  /**
   * Lifecycle callback when the element is connected to the DOM.
   * Sets up the click listener.
   */
  override connectedCallback(): void {
    super.connectedCallback();

    this.addEventListener('click', this.#handleClick);
  }

  /**
   * Follows the location, the target and the history: all of them are signals read here.
   */
  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.active = this.#matches.get();
  }

  /**
   * Follows the link through the history instead of loading its URL, except for the clicks a browser
   * answers with something else than navigating here (a modifier key: new tab, new window, download).
   */
  #handleClick = (event: MouseEvent) => {
    const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;

    if (event.defaultPrevented || (elsewhere && this.#href.get() !== undefined)) return;

    event.preventDefault();

    const history = this[HISTORY].get();
    const step = RouterLinkElement.#steps[this.to ?? ''] ?? (() => history.push(this.#path.get()!));

    step(history);
  };

  /** `Enter` follows an anchor without `href` too; the browser does it for one with. */
  #handleKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.repeat || this.#href.get() !== undefined) return;

    event.preventDefault();
    this.click();
  };

  /**
   * Lifecycle callback when the element is disconnected from the DOM.
   * Removes the click listener.
   */
  override disconnectedCallback(): void {
    super.disconnectedCallback();

    this.removeEventListener('click', this.#handleClick);
  }

  protected override render() {
    const href = this.#href.get();
    // Without an href an anchor is neither a link nor focusable by itself
    const own = href === undefined ? { role: 'link', tabindex: '0' } : {};

    return html`<a
      part="link"
      href=${ifDefined(href)}
      role=${ifDefined(own.role)}
      tabindex=${ifDefined(own.tabindex)}
      @keydown=${this.#handleKeydown}
    ><slot></slot></a>`;
  }
}

if (!customElements.get("tp-router-link")) customElements.define("tp-router-link", RouterLinkElement);
