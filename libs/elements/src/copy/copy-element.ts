import { css, html, LitElement, svg } from "lit";
import { property } from "lit/decorators.js";

import { copyText } from "./copy-text";

/** `detail` of the `tp-copy` event. */
export interface CopyEventDetail {
  /** The text that was copied. */
  value: string;
  /** Whether writing to the clipboard succeeded. */
  success: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A copy-to-clipboard button for a given text.
     *
     * @example
     * <tp-copy value="pnpm add @telperion/elements"></tp-copy>
     * <tp-copy value="bcn_...">Copy token</tp-copy>
     */
    "tp-copy": CopyElement;
  }

  interface HTMLElementEventMap {
    "tp-copy": CustomEvent<CopyEventDetail>;
  }
}

/**
 * `<tp-copy>` &mdash; a button that copies `value` to the clipboard.
 *
 * It shows a copy icon, and the slotted label when there is one. After a successful copy the icon
 * turns into a check and the `copied` attribute is set for `duration` ms, so the success state can
 * be styled (`tp-copy[copied]`). Copying uses the async Clipboard API and falls back to
 * `document.execCommand("copy")` in insecure contexts.
 *
 * The inner button has no look of its own: it fills the host and inherits font and color, so the
 * host is styled like any element (classes, utilities) and `::part(button)` reaches the button.
 *
 * @element tp-copy
 *
 * @attr {string} [value=""] - The text to copy.
 * @attr {string} [label="Copy"] - Accessible name (and tooltip) before copying.
 * @attr {string} [copied-label="Copied"] - Accessible name (and tooltip) after a successful copy.
 * @attr {number} [duration=2000] - How long the copied state lasts, in ms.
 * @attr {boolean} [disabled=false] - Disables the button.
 * @attr {boolean} copied - Read-only, reflected. Set for `duration` ms after a successful copy.
 *
 * @fires tp-copy - After a copy attempt. `detail: { value, success }`.
 *
 * @slot - Optional visible label, shown after the icon.
 *
 * @csspart button - The inner `<button>`.
 * @csspart icon - The copy / check icon.
 *
 * @cssprop --tp-copy-success-color - Icon color while `copied`. Defaults to `--tp-color-success`, then `green`.
 * @cssprop --tp-copy-icon-size - Icon size. Defaults to `1.15em`.
 * @cssprop --tp-copy-gap - Space between the icon and the label. Defaults to `0.4em`.
 *
 * @example
 * ```html
 * <tp-copy value="pnpm add @telperion/elements"></tp-copy>
 * <tp-copy value="bcn_..." label="Copy the token">Copy</tp-copy>
 * ```
 */
export class CopyElement extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    :host([hidden]) {
      display: none;
    }

    button {
      display: inline-flex;
      flex: 1;
      align-items: center;
      justify-content: center;
      gap: var(--tp-copy-gap, 0.4em);
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    button:disabled {
      cursor: default;
      opacity: 0.5;
    }

    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }

    svg {
      flex: none;
      inline-size: var(--tp-copy-icon-size, 1.15em);
      block-size: var(--tp-copy-icon-size, 1.15em);
    }

    :host([copied]) svg {
      color: var(--tp-copy-success-color, var(--tp-color-success, green));
    }
  `;

  static readonly #copyIcon = svg`<path d="M9 9h10v10H9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M5 15V5h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  static readonly #checkIcon = svg`<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;

  /** The text to copy. */
  @property()
  value = "";

  /** Accessible name (and tooltip) before copying. */
  @property()
  label = "Copy";

  /** Accessible name (and tooltip) after a successful copy. */
  @property({ attribute: "copied-label" })
  copiedLabel = "Copied";

  /** How long the copied state lasts, in ms. */
  @property({ type: Number })
  duration = 2000;

  /** Disables the button. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** Set for `duration` ms after a successful copy. Read-only. */
  @property({ type: Boolean, reflect: true })
  copied = false;

  #timer?: ReturnType<typeof setTimeout>;

  /**
   * Copies `value` and fires `tp-copy`.
   *
   * @returns Whether the copy succeeded.
   */
  async copy(): Promise<boolean> {
    const value = this.value;
    const success = await copyText(value);

    clearTimeout(this.#timer);
    this.copied = success;

    if (success) this.#timer = setTimeout(() => (this.copied = false), this.duration);

    this.dispatchEvent(
      new CustomEvent<CopyEventDetail>("tp-copy", { bubbles: true, composed: true, detail: { value, success } }),
    );

    return success;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    clearTimeout(this.#timer);
    this.copied = false;
  }

  protected override render(): unknown {
    const name = this.copied ? this.copiedLabel : this.label;

    return html`<button
      part="button"
      type="button"
      aria-label=${name}
      title=${name}
      ?disabled=${this.disabled}
      @click=${() => void this.copy()}
    ><svg part="icon" viewBox="0 0 24 24" aria-hidden="true">${this.copied ? CopyElement.#checkIcon : CopyElement.#copyIcon}</svg><slot></slot></button>`;
  }
}

if (!customElements.get("tp-copy")) customElements.define("tp-copy", CopyElement);
