import { consume } from "@lit/context";
import { css, html } from "lit";
import { state } from "lit/decorators.js";
import { DomClone } from '@telperion/dom-utils/element/dom-clone';

import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { SignalLitElement } from "@telperion/lit-kit/signal-lit-element";
import type { OptionElement } from "./option.element";
import { type SelectedContentSource, selectContext } from "./select-context";
import { SHOULD_REGISTER_TO_SELECT } from "./internal-props";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * Mirrors the currently-selected `<tp-option>`(s) of an ancestor
     * `<tp-select>`, falling back to the host's `placeholder` text when
     * the selection is empty.
     *
     * Discovers its host via `@lit/context`, so it can live anywhere in
     * the descendant composed tree — including across nested shadow DOM
     * boundaries. Selected options are deeply cloned and projected into
     * this element's light DOM; clones are inert (they don't register
     * back to the select) and carry `part="selected-content-option"`.
     *
     * Used as the default content of the `<tp-select>` trigger button,
     * but can be placed anywhere a label-style mirror is useful.
     *
     * @example
     * ```html
     * <tp-select>
     *   <button slot="button">
     *     <tp-selected-content></tp-selected-content>
     *   </button>
     *   <tp-option value="apple">Apple</tp-option>
     * </tp-select>
     * ```
     *
     * Renders into its own light DOM, so it has no slots and exposes no CSS
     * Shadow Parts of its own. The `part` attributes it stamps onto the rendered
     * placeholder span and cloned `<tp-option>`s only become real Shadow Parts
     * when this element happens to sit inside another shadow root — which is
     * what happens by default inside `<tp-select>`, so those parts (`placeholder`,
     * `selected-content-option`) are documented on `<tp-select>`.
     *
     * The empty-state markup is wrapped in `<slot name="placeholder">…</slot>`.
     * Because this element renders into light DOM, that `<slot>` ends up sitting
     * inside its host shadow root — so when used as the default content of a
     * `<tp-select>`, any `slot="placeholder"` child of the `<tp-select>` is
     * projected as the empty-state label.
     */
    "tp-selected-content": SelectedContentElement;
  }
}


/**
 * `<tp-selected-content>` &mdash; shows a copy of the selected `<tp-option>`s anywhere inside their
 * `<tp-select>`, or its `placeholder` while nothing is selected. It is the default content of the trigger.
 */
export class SelectedContentElement extends SignalLitElement {
  static override styles = (() => {
    const style = css`
      tp-selected-content {
        display: inline-block;

        & tp-option {
          display: inline-block;

          &:not(:last-of-type)::after {
            content: ",";
            white-space: pre;
            margin-right: 0.25em;
          }
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  #cloneCache = new WeakMap<OptionElement, DomClone<OptionElement>>();

  @consume({ context: selectContext, subscribe: true })
  @state()
  private select?: SelectedContentSource;

  protected override createRenderRoot() {
    return this;
  }

  protected override render(): unknown {
    const placeholder = this.select?.placeholder ?? "";
    const selectedOptions = this.select?.selectedOptions.get().map(ref => ref.deref()!).filter(Boolean) ?? [];
    const clones = this.#getOptionClones(selectedOptions);

    return !selectedOptions.length
      ? html`<slot name="placeholder"><span part="placeholder">${placeholder}</span></slot>`
      : clones.map(clone => html`${clone}`);
  }

  #getOptionClones(options: OptionElement[]): OptionElement[] {
    return options.map(option => {
      let mirror = this.#cloneCache.get(option);

      if (!mirror) {
        mirror = new DomClone(option);
        this.#cloneCache.set(option, mirror);
        mirror.clone.setAttribute("part", "selected-content-option");
        mirror.clone[SHOULD_REGISTER_TO_SELECT] = false;
      }

      return mirror.clone;
    });
  }
}

if (!customElements.get("tp-selected-content")) customElements.define("tp-selected-content", SelectedContentElement);
