import { css, type PropertyValues } from "lit";
import { property } from "lit/decorators.js";
import { computed } from "@lit-labs/signals";
import { compact } from '@telperion/js-utils/array/compact';
import { SignalLitElement } from "@telperion/lit-kit/signal-lit-element";
import { signalProperty } from "@telperion/lit-kit/signal-property";
import { locationOf } from "./history";
import { HISTORY, HistoryManaged } from "./history-managed";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A navigation link element for client-side routing.
     * It handles click events to navigate using the History API without full page reloads.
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
 * The link handles click events to navigate using the History API, preventing
 * full page reloads. It supports absolute paths, relative paths, and special
 * symbols ('back', 'forward') for browser history navigation.
 *
 * The `active` attribute automatically reflects whether the link's path
 * matches the current route, useful for styling active navigation items.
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

  /** Computed URLPattern for matching against the current route */
  #urlPattern = computed(() => {
    const { to } = this;
    if (!to || to === 'back' || to === 'forward') return null;

    try {
      return new URLPattern({ pathname: to });
    } catch {
      return null;
    }
  });
  /** Whether the target matches the current location */
  #matches = computed(() => this.#urlPattern.get()?.test({ pathname: locationOf(this[HISTORY].get()).pathname }) ?? false);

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
   * Handles click events to perform navigation.
   *
   * - For 'back'/'forward', calls the corresponding history method
   * - For relative paths, resolves them against the current location
   * - For absolute paths, navigates directly
   *
   * Prevents default link behavior to avoid full page reloads.
   *
   * @param event - The click event
   */
  #handleClick = (event: MouseEvent) => {
    const history = this[HISTORY].get();

    if (this.to === 'back') return history.back();
    if (this.to === 'forward') return history.forward();

    const currentPath = history.location.pathname + history.location.search + history.location.hash;

    let link = this.to;
    if (link?.startsWith('.')) {
      const segments = compact(currentPath.split('/'));
      const linkSegments = compact(link!.split('/'));

      for (const segment of linkSegments) {
        if (segment === '..') {
          segments.pop();
        } else if (segment !== '.') {
          segments.push(segment);
        }
      }

      link = '/' + segments.join('/');
    }

    link = link?.replaceAll('//', '/') as '/';

    this[HISTORY].get()?.push(link || '/');
  };

  /**
   * Lifecycle callback when the element is disconnected from the DOM.
   * Removes the click listener.
   */
  override disconnectedCallback(): void {
    super.disconnectedCallback();

    this.removeEventListener('click', this.#handleClick);
  }

  /**
   * Creates the render root for the element.
   * Returns the element itself to render content in light DOM.
   *
   * @returns The element itself (not a shadow root)
   */
  protected override createRenderRoot() {
    return this;
  }
}

if (!customElements.get("tp-router-link")) customElements.define("tp-router-link", RouterLinkElement);
