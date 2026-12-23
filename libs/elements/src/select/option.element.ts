import { css, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { consume, ContextRoot } from "@lit/context";

import { ACTIVE_OPTION, ACTIVE_VISIBLE, REGISTER_OPTION, SCROLLS_ACTIVE_OPTION, SHOULD_REGISTER_TO_SELECT, UNREGISTER_OPTION } from "./internal-props";
import { type OptionHost, optionHostContext } from "./option-host";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { SignalWatcherReactiveElement } from "../utils/signal-watcher-lit-element";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A single selectable item inside a `<tp-select>`.
     *
     * Discovers its host (`<tp-select>`, or any other option host) via `@lit/context`, registers itself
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
     * Its accessible name is its text, or `aria-label` when it has one: give an
     * option without visible text (an icon) an `aria-label` rather than hidden
     * text. The copy in `<tp-selected-content>` keeps it as a named image
     * (`role="img"`), so the combobox's value is the same name.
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

/**
 * `<tp-option>` &mdash; one selectable item of a `<tp-select>` or `<tp-fan>`, with its `value` and a
 * visible label. `selected` is reflected and read-only: set the host's `value` instead.
 *
 * A `ReactiveElement`, not a `LitElement`: it renders no template. Its copy in
 * `<tp-selected-content>` is kept in sync by `DomClone`, which rebuilds the copy's children from the
 * option's; Lit markers among them would be lost, and the copy's next update would throw.
 */
@customElement("tp-option")
export class OptionElement extends SignalWatcherReactiveElement {
  static styles = (() => {
    // Every `--tp-select-*` variable is read with its default as the fallback, so it can be set on the
    // option, the select or any ancestor. In `@layer base`, so a consumer's unlayered rules win.
    // The option is transparent by default: the panel's background shows through, and the hover and
    // selection tints are see-through colors that work on any panel background.
    const style = css`
      @layer base {
        tp-option:not([part="selected-content-option"]) {
          /* The selection tint: the select's shade-mixer color, faded by --tp-select-selection-percent. */
          --tp-select-calc-option-color: var(--tp-select-option-color, transparent);
          --tp-select-calc-selection-color: var(--tp-select-selection-color, color-mix(in oklab, var(--tp-calc-element-color, var(--tp-color-contrast)) var(--tp-select-selection-percent, 15%), transparent));
          --tp-select-calc-highlight-percent: var(--tp-select-highlight-percent, 10%);

          display: block;
          cursor: pointer;
          padding: var(--tp-select-option-padding, 0.25em 0.5em);
          background: var(--tp-select-calc-option-color);
          -webkit-tap-highlight-color: transparent;

          /* Highlight while pressed everywhere; on hover only where a pointer can hover,
             so the highlight does not stick after a tap on touch screens. */
          &:active {
            background: color-mix(in oklab, var(--tp-select-calc-option-color) calc(100% - var(--tp-select-calc-highlight-percent)), var(--tp-select-highlight-color, var(--tp-color-contrast)) var(--tp-select-calc-highlight-percent));
          }

          @media (hover: hover) {
            &:hover {
              background: color-mix(in oklab, var(--tp-select-calc-option-color) calc(100% - var(--tp-select-calc-highlight-percent)), var(--tp-select-highlight-color, var(--tp-color-contrast)) var(--tp-select-calc-highlight-percent));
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
            background: var(--tp-select-calc-selection-color);
            color: var(--tp-select-selection-contrast-color, currentColor);

            &:active {
              background: color-mix(in oklab, var(--tp-select-calc-selection-color) calc(100% - var(--tp-select-calc-highlight-percent)), var(--tp-select-highlight-color, var(--tp-color-contrast)) var(--tp-select-calc-highlight-percent));
            }

            @media (hover: hover) {
              &:hover {
                background: color-mix(in oklab, var(--tp-select-calc-selection-color) calc(100% - var(--tp-select-calc-highlight-percent)), var(--tp-select-highlight-color, var(--tp-color-contrast)) var(--tp-select-calc-highlight-percent));
              }
            }
          }
        }
      }
    `;

    adoptDocumentStyles(style);

    return style;
  })();

  /** The element this option sits in (`<tp-select>`, `<tp-fan>`, …). */
  /**
   * In parsed HTML an option may be upgraded before its host (`<tp-option>` is defined first), so its
   * context request finds no provider yet. A root on the document keeps such requests and answers them
   * once the host's provider connects. Not in Node, where there is no document.
   */
  private static readonly contextRoot = typeof document === "undefined"
    ? null
    : (() => {
      const root = new ContextRoot();

      root.attach(document.documentElement);

      return root;
    })();

  @consume({ context: optionHostContext, subscribe: true })
  @state()
  private host?: OptionHost;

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

  /** `aria-label`, watched: the copy in `<tp-selected-content>` is a named image while it is set. */
  @property({ attribute: "aria-label" })
  private label: string | null = null;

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

    this.host?.[REGISTER_OPTION](this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    if (!this[SHOULD_REGISTER_TO_SELECT]) return;

    this.host?.[UNREGISTER_OPTION](this);
  }

  /**
   * Reflect `selected` state by reading the parent's signal during the
   * normal Lit update. `SignalWatcher` auto-tracks signal access here, so
   * the option will re-render whenever the selection changes — without
   * the disposal-race that `updateEffect` exposes.
   */
  protected override willUpdate(_changed: PropertyValues): void {
    // Mirrors in `<tp-selected-content>` show the value inside the combobox: they are no options.
    // One with an `aria-label` is an image of that name (the attribute: axe-core reads no internals),
    // since a generic element's label does not count.
    if (!this[SHOULD_REGISTER_TO_SELECT]) {
      const role = this.label ? "img" : null;

      this.#internals.role = role;

      if (role) this.setAttribute("role", role);
      else this.removeAttribute("role");

      return;
    }

    this.#internals.role = "option";
    // axe-core (4.10) does not read roles from ElementInternals: without the attribute it reports
    // the listbox as having no options. An author's own `role` is left alone.
    if (!this.hasAttribute("role")) this.setAttribute("role", "option");

    const next = this.host?.selectedOptions
      .get()
      .some((ref) => ref.deref() === this) ?? false;

    this.toggleAttribute("selected", next);
    this.#internals.ariaSelected = String(next);
    this.#internals.ariaDisabled = this.disabled ? "true" : null;

    this.active = this.host?.[ACTIVE_OPTION].get() === this;
    this.activeVisible = this.active && (this.host?.[ACTIVE_VISIBLE].get() ?? false);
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

    // The host may arrive after connecting (upgraded later) or change (the option moved): register
    // with the one it has now.
    if (changed.has("host") && this[SHOULD_REGISTER_TO_SELECT]) {
      (changed.get("host") as OptionHost | undefined)?.[UNREGISTER_OPTION](this);
      this.host?.[REGISTER_OPTION](this);
    }

    if (changed.has("active") && this.active && this.host?.[SCROLLS_ACTIVE_OPTION]) {
      this.scrollIntoView({ block: "nearest" });
    }
  }

  protected override createRenderRoot() {
    return this;
  }

}
