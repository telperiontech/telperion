import { css, html, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { consume } from "@lit/context";

import { ACTIVE_OPTION, ACTIVE_VISIBLE, REGISTER_OPTION, SHOULD_REGISTER_TO_SELECT, UNREGISTER_OPTION } from "./internal-props";
import { selectContext } from "./select-context";
import type { SelectElement } from "./select.element";
import { adoptDocumentStyles } from "@telperion/dom-utils/adopt-document-styles";
import { SignalWatcherLitElement } from "../utils/signal-watcher-lit-element";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A single selectable item inside a `<tp-select>`.
     *
     * Discovers its host `<tp-select>` via `@lit/context`, registers itself
     * on connect, and reflects its own selected state through the
     * `selected` attribute (read-only — set selection by clicking, by
     * mutating `tp-select.value`, or by calling
     * `selectOption()`/`deselectOption()`/`toggleOption()` on the host).
     *
     * Exposes `role="option"`, `aria-selected` and `aria-disabled` through
     * `ElementInternals`. The only light-DOM ARIA attribute it adds is
     * `role="option"` when the option has no `role` of its own, because
     * axe-core does not read roles from `ElementInternals` yet. The option
     * the keyboard points at while the list is open matches the
     * `:state(active)` custom state (Safari 17.4+) and carries `data-active`.
     * It is outlined only while the keyboard drives the list (like
     * `:focus-visible`), when it also matches `:state(active-visible)` and
     * carries `data-active-visible`; opening the list by mouse or touch, or
     * hovering it, shows no outline.
     *
     * @example
     * ```html
     * <tp-select>
     *   <tp-option value="apple">Apple</tp-option>
     *   <tp-option value="banana">Banana</tp-option>
     * </tp-select>
     * ```
     *
     * @attr value    - The submitted value when this option is selected.
     * @attr selected - Reflects current selection state (do not set manually).
     * @attr disabled - The option cannot be picked, and the keyboard skips it.
     *
     * @attr data-active - The keyboard points at this option while the list is open (do not set manually).
     * @attr data-active-visible - This option is active and the keyboard drives the list, so it is
     *                             outlined, like `:focus-visible` (do not set manually).
     * @cssstate active - The keyboard points at this option while the list is open (Safari 17.4+).
     * @cssstate active-visible - This option is active and the keyboard drives the list (Safari 17.4+).
     *
     * @slot - Visible label for the option.
     */
    "tp-option": OptionElement;
  }
}

@customElement("tp-option")
export class OptionElement extends SignalWatcherLitElement {
  static styles = (() => {
    const style = css`
      tp-option:not([part="selected-content-option"]) {
        display: block;
        cursor: pointer;
        background: var(--tp-select-option-color, white);
        -webkit-tap-highlight-color: transparent;

        /* Highlight while pressed everywhere; on hover only where a pointer can hover,
           so the highlight does not stick after a tap on touch screens. */
        &:active {
          background: color-mix(in oklab, var(--tp-select-option-color, white) calc(100% - var(--tp-select-highlight-percent, 20%)), black var(--tp-select-highlight-percent, 20%));
        }

        @media (hover: hover) {
          &:hover {
            background: color-mix(in oklab, var(--tp-select-option-color, white) calc(100% - var(--tp-select-highlight-percent, 20%)), black var(--tp-select-highlight-percent, 20%));
          }
        }

        /* Only while the keyboard drives the list, like :focus-visible: no outline after opening it
           by mouse or touch. The attribute, not :state(active-visible): a selector the engine does
           not know (Safari before 17.4) would drop the rule. The state stays for consumers' own
           styles. */
        &[data-active-visible] {
          outline: 2px solid var(--tp-select-active-outline-color, currentColor);
          outline-offset: -2px;
        }

        /* Muted, but still readable (AA contrast on the default white): checkers that do not read
           aria-disabled from ElementInternals do not exempt it from the contrast rules.
           A fixed gray (Chromium's GrayText, 5.1:1 on white), not GrayText itself: WebKit's
           GrayText is lighter and fails AA. */
        &[disabled] {
          cursor: not-allowed;
          color: var(--tp-select-disabled-color, #6d6d6d);
        }

        &[selected] {
          background: var(--tp-select-selection-color, #0078d4);
          color: var(--tp-select-selection-contrast-color, white);

          &:active {
            background: color-mix(in oklab, var(--tp-select-selection-color, #0078d4) calc(100% - var(--tp-select-highlight-percent, 20%)), black var(--tp-select-highlight-percent, 20%));
          }

          @media (hover: hover) {
            &:hover {
              background: color-mix(in oklab, var(--tp-select-selection-color, #0078d4) calc(100% - var(--tp-select-highlight-percent, 20%)), black var(--tp-select-highlight-percent, 20%));
            }
          }
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  @consume({ context: selectContext, subscribe: true })
  @state()
  private select?: SelectElement;

  [SHOULD_REGISTER_TO_SELECT] = true;

  readonly #internals = this.attachInternals();

  /** Live `ElementInternals` (role, `aria-selected`, `aria-disabled`, the `active` state). */
  get internals(): ElementInternals {
    return this.#internals;
  }

  @property({ type: String, reflect: true })
  value = "";

  /** When true, the option cannot be picked and keyboard navigation skips it. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /**
   * Whether the keyboard points at this option (the combobox's `aria-activedescendant`). Reflected
   * as `data-active` for the styles: the `active` custom state needs Safari 17.4.
   */
  @property({ type: Boolean, reflect: true, attribute: "data-active" })
  private active = false;

  /**
   * Whether this option is active and the keyboard drives the list, so it is outlined (like
   * `:focus-visible`). Reflected as `data-active-visible`, mirrored by the `active-visible` state.
   */
  @property({ type: Boolean, reflect: true, attribute: "data-active-visible" })
  private activeVisible = false;

  override connectedCallback(): void {
    super.connectedCallback();

    if (!this[SHOULD_REGISTER_TO_SELECT]) return;

    this.select?.[REGISTER_OPTION](this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    if (!this[SHOULD_REGISTER_TO_SELECT]) return;

    this.select?.[UNREGISTER_OPTION](this);
  }

  /**
   * Reflect `selected` state by reading the parent's signal during the
   * normal Lit update. `SignalWatcher` auto-tracks signal access here, so
   * the option will re-render whenever the selection changes — without
   * the disposal-race that `updateEffect` exposes.
   */
  protected override willUpdate(_changed: PropertyValues): void {
    // Mirrors in `<tp-selected-content>` show the value inside the combobox: they are no options.
    if (!this[SHOULD_REGISTER_TO_SELECT]) {
      this.#internals.role = null;
      this.removeAttribute("role");
      return;
    }

    this.#internals.role = "option";
    // axe-core (4.10) does not read roles from ElementInternals: without the attribute it reports
    // the listbox as having no options. An author's own `role` is left alone.
    if (!this.hasAttribute("role")) this.setAttribute("role", "option");

    const next = this.select?.selectedOptions
      .get()
      .some((ref) => ref.deref() === this) ?? false;

    this.toggleAttribute("selected", next);
    this.#internals.ariaSelected = String(next);
    this.#internals.ariaDisabled = this.disabled ? "true" : null;

    this.active = this.select?.[ACTIVE_OPTION].get() === this;
    this.activeVisible = this.active && (this.select?.[ACTIVE_VISIBLE].get() ?? false);
    this.#setState("active", this.active);
    this.#setState("active-visible", this.activeVisible);
  }

  /** No CustomStateSet before Safari 17.4: the `data-*` attributes are all there is then. */
  #setState(name: string, on: boolean): void {
    if (on) {
      this.#internals.states?.add(name);
    } else {
      this.#internals.states?.delete(name);
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has("active") && this.active) {
      this.scrollIntoView({ block: "nearest" });
    }
  }

  protected override createRenderRoot() {
    return this;
  }

  protected override render() {
    return html``;
  }
}
