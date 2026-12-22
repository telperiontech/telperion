import { html, LitElement, nothing, type PropertyValues } from "lit";
import { property, query } from "lit/decorators.js";

import { dialogStyles } from "./styles";

/**
 * How the user can close a `<tp-dialog>`, forwarded to the native `closedby` attribute.
 *
 * - `any`: close requests (`Esc`) and clicks on the backdrop (light dismiss).
 * - `closerequest`: close requests only.
 * - `none`: only the content (a `form[method=dialog]`) or the `open` property.
 */
export type DialogClosedBy = "any" | "closerequest" | "none";

/** `detail` of the `tp-dialog-close` event. */
export interface DialogCloseEventDetail {
  /**
   * The native dialog's `returnValue`: the `value` of the button that submitted a
   * `form[method=dialog]`, or `""` when the dialog was dismissed (`Esc`, backdrop).
   */
  returnValue: string;
}

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A modal dialog driven by the `open` property, built on the native `<dialog>`.
     *
     * @example
     * ```html
     * <tp-dialog open>
     *   <form method="dialog">
     *     <p>Delete this item?</p>
     *     <button value="cancel">Cancel</button>
     *     <button value="confirm">Delete</button>
     *   </form>
     * </tp-dialog>
     * ```
     */
    "tp-dialog": DialogElement;
  }

  interface HTMLElementEventMap {
    "tp-dialog-close": CustomEvent<DialogCloseEventDetail>;
  }
}

/**
 * `<tp-dialog>` &mdash; a modal dialog whose state is the `open` property.
 *
 * - `open` set to `true` shows the inner native `<dialog>` with `showModal()`; `false` closes it.
 * - When the **user** closes it (`Esc`, the backdrop with `closedby="any"`, or a
 *   `form[method=dialog]` in its content), `open` turns `false` and `tp-dialog-close` fires with
 *   the dialog's `returnValue`. Setting `open` to `false` from outside closes it silently.
 * - Slotted `form[method=dialog]` (and submitters with `formmethod="dialog"`) close it with the
 *   submitter's `value` as `returnValue`, like they close a native `<dialog>` they are inside of.
 *   The submitter is a native `<button>` or a `<tp-button type="submit">`.
 *   A submission whose `submit` event is cancelled leaves it open.
 * - Every close (by the user or from outside) gives the focus back to the element that had it when
 *   the dialog opened. The native dialog does that itself, except when the focus was inside an
 *   `<iframe>`: then it leaves the focus on `body`, so `<tp-dialog>` focuses the iframe again (if it
 *   is still connected and nothing else took the focus).
 *
 * @element tp-dialog
 *
 * @attr {boolean} [open=false] - Whether the dialog is shown (modal). Reflected.
 * @attr {"any" | "closerequest" | "none"} [closedby="closerequest"] - How the user can close it; forwarded to the native `closedby`.
 * @attr {string} [label=""] - Accessible name of the dialog (`aria-label` of the inner `<dialog>`).
 *
 * @fires tp-dialog-close - When the user closes the dialog. `detail: { returnValue }`.
 *
 * @slot - The dialog content.
 *
 * @csspart dialog - The inner native `<dialog>`; `::part(dialog)::backdrop` reaches its backdrop.
 *
 * @cssprop --tp-dialog-max-width - Maximum width. Defaults to `32rem` (and never wider than the viewport).
 * @cssprop --tp-dialog-padding - Defaults to `1.5rem`.
 * @cssprop --tp-dialog-border - Defaults to `0`.
 * @cssprop --tp-dialog-radius - Defaults to `0.5rem`.
 * @cssprop --tp-dialog-background - Defaults to `Canvas`.
 * @cssprop --tp-dialog-color - Defaults to `CanvasText`.
 * @cssprop --tp-dialog-shadow - Defaults to a soft drop shadow.
 * @cssprop --tp-dialog-backdrop - Backdrop background. Defaults to `rgb(0 0 0 / 40%)`.
 * @cssprop --tp-dialog-duration - Length of the open/close animation. Defaults to `150ms`; `0s` turns it off.
 * @cssprop --tp-dialog-easing - Timing function of the animation. Defaults to `ease-out`.
 * @cssprop --tp-dialog-start-scale - Scale the dialog grows from when it opens (and shrinks to when it closes). Defaults to `0.95`; `1` with `prefers-reduced-motion: reduce`.
 * @cssprop --tp-dialog-clip-path - `clip-path` of the dialog, for a shape other than a rounded box. Defaults to `none`.
 *
 * @example
 * ```html
 * <tp-dialog open closedby="any" label="Delete item">
 *   <form method="dialog">
 *     <p>Delete this item?</p>
 *     <button value="cancel">Cancel</button>
 *     <button value="confirm">Delete</button>
 *   </form>
 * </tp-dialog>
 * ```
 */
export class DialogElement extends LitElement {
  static override styles = dialogStyles;

  /** Whether the dialog is shown (modal). */
  @property({ type: Boolean, reflect: true })
  open = false;

  /** How the user can close the dialog; forwarded to the native `closedby` attribute. */
  @property()
  closedby: DialogClosedBy = "closerequest";

  /** Accessible name of the dialog. */
  @property()
  label = "";

  @query("dialog", true)
  private readonly dialog!: HTMLDialogElement;

  /**
   * The element that had the focus in this document when the dialog opened. When the focus was
   * inside an iframe it is that `<iframe>`: the native dialog keeps no previously focused element
   * then, so {@link DialogElement.#restoreFocus} gives the focus back to it.
   */
  #opener: Element | null = null;

  /** The native dialog's `returnValue` from the last time it closed. */
  get returnValue(): string {
    return this.dialog?.returnValue ?? "";
  }

  protected override render(): unknown {
    return html`<dialog
      part="dialog"
      closedby=${this.closedby}
      aria-label=${this.label || nothing}
      @close=${this.#onClose}
      @submit=${this.#onSubmit}
    ><slot></slot></dialog>`;
  }

  /** Brings the native dialog in line with `open`. */
  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);

    if (this.open === this.dialog.open) return;

    if (!this.open) return this.dialog.close();

    this.#opener = this.ownerDocument.activeElement;
    this.dialog.returnValue = "";
    this.dialog.showModal();
  }

  /**
   * The native dialog closed. If `open` is still `true` the user closed it, so `open` follows
   * and the close is reported; when `open` was set to `false` from outside it is already `false`.
   */
  #onClose(): void {
    this.#restoreFocus();

    if (!this.open) return;

    this.open = false;
    this.dispatchEvent(
      new CustomEvent<DialogCloseEventDetail>("tp-dialog-close", {
        bubbles: true,
        composed: true,
        detail: { returnValue: this.dialog.returnValue },
      }),
    );
  }

  /**
   * Gives the focus back to the element that had it when the dialog opened, when the native dialog
   * left it nowhere (see {@link DialogElement.#lostFocus}). That happens when the focus was inside an iframe: Chromium records
   * no previously focused element for the dialog then. Where the native dialog restored the focus
   * (any other opener), the focus is not on `body` and it is left as it is.
   */
  #restoreFocus(): void {
    const opener = this.#opener;
    const active = this.ownerDocument.activeElement;
    this.#opener = null;

    if (!(opener instanceof HTMLElement) || !opener.isConnected || !this.#lostFocus(active)) return;

    opener.focus();
  }

  /**
   * Whether the close left the focus nowhere: on `body`, or still on an element in the closed
   * dialog, which Chromium moves to `body` only at its next focus fixup.
   */
  #lostFocus(active: Element | null): boolean {
    return active === null || active === this.ownerDocument.body || this.contains(active);
  }

  /**
   * Slotted content is not a DOM descendant of the shadow `<dialog>`, so a `method=dialog` form
   * in it does not close the dialog natively. The `submit` event still reaches the `<dialog>`
   * through the slot, so close it here the way the browser would.
   */
  #onSubmit(event: SubmitEvent): void {
    if (event.defaultPrevented || !DialogElement.#isDialogSubmission(event, this)) return;

    this.dialog.close(DialogElement.#submitterValue(event.submitter));
  }

  /** Whether the submission is `method=dialog` and its form belongs to `owner` (not to a nested `<tp-dialog>`). */
  static #isDialogSubmission(event: SubmitEvent, owner: DialogElement): boolean {
    const form = event.target;

    if (!(form instanceof HTMLFormElement) || form.closest("tp-dialog") !== owner) return false;

    const method = event.submitter?.getAttribute("formmethod")?.toLowerCase() ?? form.method;

    return method === "dialog";
  }

  /** The submitter's `value` attribute, or `undefined` to keep `returnValue` (as the native dialog does). */
  static #submitterValue(submitter: HTMLElement | null): string | undefined {
    return submitter?.getAttribute("value") ?? undefined;
  }
}

if (!customElements.get("tp-dialog")) customElements.define("tp-dialog", DialogElement);
