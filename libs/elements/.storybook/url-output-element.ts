import { customElement } from "lit/decorators.js";
import { computed, html, signal } from "@lit-labs/signals";
import { HISTORY, HistoryManaged } from "../src/router/history-managed";
import { locationOf } from "../src/router/history";
import { SignalLitElement } from "@telperion/lit-kit/signal-lit-element";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A debugging component that displays the current history URL and the actual browser URL.
     * Useful for understanding the difference between router state and browser location.
     */
    "url-output-element": UrlOutputElement;
  }
}

/**
 * A custom element for displaying router history URL and actual browser URL.
 *
 * This component is useful for debugging and demonstrations to visualize:
 * - The URL from the router's history object (pathname + search + hash)
 * - The actual browser window URL (from window.location)
 *
 * This helps understand the difference between router-managed navigation
 * (especially with memory or hash history) and the browser's actual location.
 *
 * @example
 * ```html
 * <!-- Show URLs for browser history -->
 * <tp-url-output history="browser"></tp-url-output>
 *
 * <!-- Show URLs for hash history -->
 * <tp-url-output history="hash"></tp-url-output>
 *
 * <!-- Show URLs for memory history (browser URL won't change) -->
 * <tp-url-output history="memory"></tp-url-output>
 * ```
 */
@customElement('url-output-element')
export class UrlOutputElement extends HistoryManaged(SignalLitElement) {
  #browserUrl = signal(location.href);
  #historyUrl = computed(() => {
    const { pathname, search, hash } = locationOf(this[HISTORY].get());

    return pathname + search + hash;
  });

  override connectedCallback(): void {
    super.connectedCallback();

    addEventListener('popstate', this.#onLocationChange);
    addEventListener('pushstate', this.#onLocationChange);
    addEventListener('hashchange', this.#onLocationChange);
  }

  protected override render() {
    return html`
      <div>
        <strong>History URL:</strong> ${this.#historyUrl}
      </div>
      <div>
        <strong>Browser URL:</strong> ${this.#browserUrl}
      </div>
    `;
  }

  #onLocationChange = () => {
    this.#browserUrl.set(window.location.href);
  };

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    removeEventListener('popstate', this.#onLocationChange);
    removeEventListener('pushstate', this.#onLocationChange);
    removeEventListener('hashchange', this.#onLocationChange);
  }
}
