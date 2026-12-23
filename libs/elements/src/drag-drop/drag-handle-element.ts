import { getParents } from "@telperion/dom-utils/element/get-parents";
import { html, LitElement, type TemplateResult } from "lit";

import { DragElement } from "./drag-element";
import { REGISTER_HANDLE_PROP, UNREGISTER_HANDLE_PROP } from "./private-props";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * Restricts where a `<tp-drag>` can be grabbed. Once a `<tp-drag>` has at
     * least one handle among its descendants, dragging only starts from one of
     * them. A handle belongs to its nearest `<tp-drag>` ancestor.
     *
     * @example
     * ```html
     * <tp-drag>
     *   <tp-drag-handle>⠿</tp-drag-handle>
     *   Only the dots start a drag; this text can be selected.
     * </tp-drag>
     * ```
     */
    "tp-drag-handle": DragHandleElement;
  }
}

/**
 * `<tp-drag-handle>` &mdash; restricts where its nearest `<tp-drag>` ancestor can be grabbed: with
 * at least one handle inside, a drag only starts from a handle.
 */
export class DragHandleElement extends LitElement {
  get #parent(): DragElement | null {
    for (const parent of getParents(this)) {
      if (parent instanceof DragElement) {
        return parent;
      }
    }

    return null;
  }

  override connectedCallback(): void {
    super.connectedCallback();

    this.draggable = true;
    this.#parent?.[REGISTER_HANDLE_PROP](this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    this.#parent?.[UNREGISTER_HANDLE_PROP](this);
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

if (!customElements.get("tp-drag-handle")) customElements.define("tp-drag-handle", DragHandleElement);
