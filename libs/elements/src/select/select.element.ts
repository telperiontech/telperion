import { provide } from "@lit/context";
import { computed, signal, Signal } from "@lit-labs/signals";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { sliceBefore } from '@telperion/js-utils/array/slice-before';
import { debounceWithKey } from "@telperion/js-utils/function/debounce";

import { selectContext } from "./select-context";
import { SelectedContentElement } from "./selected-content.element";
import { OptionElement } from "./option.element";
import { ACTIVE_OPTION, ACTIVE_VISIBLE, REGISTER_OPTION, UNREGISTER_OPTION } from "./internal-props";
import { SelectChangeEvent } from "./select-change-event";
import { SelectKeyboard, type SelectKeyIntent } from "./select-keyboard";
import { ShadeMixerSignalWatcherLitElement } from "../utils/signal-watcher-lit-element";
import { ShadeMixerLitElement } from "../utils/shade-mixer-lit-element";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import { PopoverElement } from "../popover";


declare global {
  interface HTMLElementTagNameMap {
    /**
     * A form-associated, framework-agnostic selectbox.
     *
     * Composes `<tp-popover>` for placement and `<tp-option>` for items.
     * Single-select by default; switches to multi-select via `max`.
     *
     * @example Single-select
     * ```html
     * <tp-select name="fruit" required>
     *   <tp-option value="apple">Apple</tp-option>
     *   <tp-option value="banana">Banana</tp-option>
     * </tp-select>
     * ```
     *
     * @example Multi-select with eviction limit
     * ```html
     * <tp-select name="tags" max="3">…</tp-select>
     * <tp-select name="tags" max="infinite">…</tp-select>
     * ```
     *
     * @example Custom trigger content
     * ```html
     * <tp-select aria-label="Letter">
     *   <span slot="button">Open</span>
     *   <tp-option value="a">A</tp-option>
     * </tp-select>
     * ```
     *
     * Accessibility follows the WAI-ARIA APG "select-only combobox" pattern:
     * the trigger is `role="combobox"` (with `aria-expanded`,
     * `aria-controls` and `aria-activedescendant`), the panel is
     * `role="listbox"` (`aria-multiselectable` when `max > 1`) and each
     * `<tp-option>` is `role="option"`. Focus stays on the trigger; the
     * keyboard moves the active option (`ArrowUp` / `ArrowDown` / `Home` /
     * `End` / type-ahead), `Enter` / `Space` open and pick, `Escape` and
     * `Tab` close. The combobox is named by `<label for>`, a wrapping
     * `<label>`, or `aria-label` / `aria-labelledby` on the host;
     * `aria-describedby` and `aria-invalid` on the host reach it too.
     * The active option is outlined only while the keyboard drives the list
     * (like `:focus-visible`): opening it by mouse or touch shows no outline,
     * a key press shows it, a pointer press or hover hides it again.
     * Content slotted into `button` sits inside the combobox, so it must not
     * be interactive itself (use a `<span>`, not a `<button>`).
     *
     * @attr value       - Comma-joined list of selected `<tp-option>` values
     *                     (read-only; derived from `selectedOptions`).
     * @attr placeholder - Text shown by `<tp-selected-content>` when no
     *                     option is selected.
     * @attr max         - `1` (default) for single-select, any positive integer
     *                     for multi-select with FIFO eviction, or `infinite`
     *                     for unbounded selection.
     * @attr min         - Minimum number of options that must remain selected
     *                     (`0` by default). When the current selection size is
     *                     at or below `min`, further deselection attempts are
     *                     ignored — the option stays selected.
     * @attr name        - Form field name.
     * @attr disabled    - Non-interactive; excluded from form submission.
     * @attr required    - Empty selection triggers `valueMissing`.
     * @attr open        - Reflects the popover's open state (read-only).
     * @attr color       - Palette token from the shared shade-mixer system
     *                     (`primary`, `secondary`, `success`, … or any
     *                     custom token defined via `--tp-element-color`).
     *                     Drives the selected-option tint
     *                     (`--tp-select-selection-color`: the color faded
     *                     to `--tp-select-selection-percent`). Inherited
     *                     from `ShadeMixerLitElement`.
     * @attr shade       - `0`–`1000` (default `500`). Lightens (`<500`,
     *                     mixes white) or darkens (`>500`, mixes black) the
     *                     resolved `color` before it feeds the selection
     *                     highlight. Inherited from `ShadeMixerLitElement`.
     * @attr mixer       - Read-only output (`none` / `black` / `white`)
     *                     auto-derived from `shade`. Inherited from
     *                     `ShadeMixerLitElement`.
     *
     * @method togglePopover - Open, close, or toggle the dropdown popover.
     *                        Overrides the native
     *                        {@link HTMLElement.togglePopover} and delegates
     *                        to the inner `<tp-popover>` (the host element
     *                        itself is not the popover). Pass `true` /
     *                        `false` (or `{ force }`) to force a state, or
     *                        omit to toggle. Returns the resulting open
     *                        state.
     * @method showPopover   - Open the dropdown popover. Overrides the native
     *                        {@link HTMLElement.showPopover} and delegates to
     *                        the inner `<tp-popover>`.
     * @method hidePopover   - Close the dropdown popover. Overrides the native
     *                        {@link HTMLElement.hidePopover} and delegates to
     *                        the inner `<tp-popover>`.
     *
     * @slot button    - Replaces the default trigger button.
     * @slot indicator - Replaces the default open/close caret (`▾`) shown
     *                   inside the trigger button. Rendered next to
     *                   `<tp-selected-content>`; rotates 180° while the
     *                   select is `open` (via the `[pseudo="indicator"]`
     *                   styling).
     * @slot popover   - Replaces the default rendering of the host's children
     *                   inside the panel. Use this when you want to keep the
     *                   `<tp-option>`s registered in the select context — so
     *                   selection, validation and form submission still work —
     *                   but display something else in the popover (a message,
     *                   a search field, a custom layout, …) instead of the
     *                   default option list.
     * @slot placeholder - Replaces the default placeholder span inside
     *                   `<tp-selected-content>` when no option is selected.
     *                   Forwarded by the light-DOM `<slot name="placeholder">`
     *                   that `<tp-selected-content>` renders, so any direct
     *                   child of `<tp-select>` carrying `slot="placeholder"`
     *                   is projected as the empty-state label (icon + text,
     *                   custom markup, etc.).
     * @slot           - Default slot inside the popover (where `<tp-option>`s go).
     *
     * @csspart button                   - The trigger wrapper.
     * @csspart indicator                - The default open/close caret (`▾`).
     *                                     Rotated 180° while the select is `open`.
     *                                     Suppressed when the `indicator` slot is
     *                                     filled.
     * @csspart popover                  - The `<tp-popover>` panel.
     * @csspart selected-content         - The default `<tp-selected-content>`.
     * @csspart placeholder              - The `<span>` rendered by the default
     *                                     `<tp-selected-content>` when no option
     *                                     is selected (renders the `placeholder`
     *                                     attribute). Exposed because
     *                                     `<tp-selected-content>` is light-DOM
     *                                     and lives inside this element's shadow
     *                                     root by default.
     * @csspart selected-content-option  - Each cloned `<tp-option>` mirrored by
     *                                     the default `<tp-selected-content>`.
     *                                     Exposed for the same reason as
     *                                     `placeholder`. Set on the clones
     *                                     themselves — use
     *                                     `tp-select::part(selected-content-option)`
     *                                     to style them.
     *
     * Default styles sit in `@layer base` and read every value from a
     * `--tp-select-*` variable with its default as the fallback, so the
     * variables can be set on the select or any ancestor, and unlayered
     * `::part()` / `tp-option` rules win without `!important`.
     *
     * @cssprop [--tp-select-button-background=var(--tp-color-white)] - Trigger background.
     * @cssprop [--tp-select-button-padding=0.25em 0.5em] - Trigger padding.
     * @cssprop [--tp-select-panel-background=var(--tp-color-white)] - Panel background.
     * @cssprop [--tp-select-panel-text-color=var(--tp-color-contrast)] - Panel text color.
     * @cssprop [--tp-select-panel-border=1px solid color-mix(in oklab, var(--tp-color-contrast) 20%, transparent)] - Panel border.
     * @cssprop [--tp-select-panel-radius=0.375em] - Panel corner radius.
     * @cssprop [--tp-select-panel-shadow=0 0.25em 0.75em color-mix(in oklab, var(--tp-color-black) 15%, transparent)] - Panel shadow.
     * @cssprop [--tp-select-panel-padding=0.25em 0] - Padding around the option list.
     * @cssprop [--tp-select-panel-gap=0.25em] - Space between the trigger and the panel.
     * @cssprop [--tp-select-panel-min-width=var(--tp-popover-anchor-width)] - Minimum panel width (the trigger's width).
     * @cssprop [--tp-select-panel-max-height=20em] - Maximum panel height; the list scrolls beyond it.
     * @cssprop [--tp-select-option-color=transparent] - Option background.
     * @cssprop [--tp-select-option-padding=0.25em 0.5em] - Option padding.
     * @cssprop --tp-select-selection-color - Selected-option background; defaults to `color` faded to `--tp-select-selection-percent`.
     * @cssprop [--tp-select-selection-percent=15%] - Strength of the selection tint (`100%` is the solid `color`).
     * @cssprop [--tp-select-selection-contrast-color=currentColor] - Selected-option text color.
     * @cssprop [--tp-select-highlight-color=var(--tp-color-contrast)] - Color blended into an option on hover / press.
     * @cssprop [--tp-select-highlight-percent=10%] - Hover / press blend strength.
     * @cssprop [--tp-select-active-outline-color=currentColor] - Outline of the keyboard-active option.
     * @cssprop [--tp-select-disabled-color=#6d6d6d] - Text color of a disabled option.
     *
     * @fires change - {@link SelectChangeEvent} dispatched when the selected
     *                 option set changes. Bubbles, not composed (mirrors the
     *                 native `<select>` `change` event). Not fired on initial
     *                 mount or when the selection is re-set to the same value.
     *                 `userInitiated` tells a pick by mouse or keyboard from a
     *                 programmatic change.
     * @fires toggle - `ToggleEvent` (does not bubble) dispatched on the host
     *                 when the listbox opens or closes, like the native
     *                 popover `toggle` event.
     */
    "tp-select": SelectElement;
  }
}

@customElement("tp-select")
export class SelectElement extends ShadeMixerSignalWatcherLitElement {
  static formAssociated = true;

  /** Focusing the host (e.g. by clicking its `<label>`) focuses the combobox inside. */
  static shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, delegatesFocus: true };

  private static ALLOWED_OPTION_ELEMENTS = [OptionElement];

  /** Elements that take focus themselves; a press on one inside the panel may move focus there. */
  private static FOCUSABLE = "input, textarea, select, button, a[href], [tabindex], [contenteditable]";

  /**
   * The elements an ID reference list (`aria-labelledby`, …) on `host` points at, in its tree.
   * The root is a Document or ShadowRoot while connected and the top Element of the subtree while
   * detached (the signal watcher may re-render then); `querySelector` works on all three.
   */
  private static referenced(host: Element, ids: string | null): Element[] | null {
    const root = host.getRootNode() as ParentNode;
    const elements = (ids ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map(id => root.querySelector(`#${CSS.escape(id)}`))
      .filter((element): element is HTMLElement => element !== null);

    return elements.length ? elements : null;
  }

  /**
   * The text of `elements` (e.g. `<label>`s) without the text inside `host`, so a wrapping
   * `<label>` names the select without the labels of its options.
   */
  private static textOf(elements: readonly Element[], host: Element): string | null {
    const text = elements
      .map(element => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
          acceptNode: node => host.contains(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
        });
        const parts: string[] = [];
        while (walker.nextNode()) parts.push(walker.currentNode.nodeValue ?? "");
        return parts.join("");
      })
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    return text || null;
  }

  /** Whether a press inside the panel lands on something focusable (which then keeps its focus). */
  private static pressesFocusable(event: Event): boolean {
    const target = event.composedPath()[0];
    return target instanceof Element && target.closest(SelectElement.FOCUSABLE) !== null;
  }

  static styles = (() => {
    // The `--tp-select-*` variables are not declared here: every use reads them with its default as
    // the fallback, so a consumer can set them on the select or on any ancestor (e.g. `:root`).
    const variables = css`
      ${ShadeMixerLitElement.shadedElementStyles}
    `;

    const shadowStyles = css`
      @layer base {
        :host {
          ${variables}
          position: relative;
          display: inline-flex;
          height: fit-content;
        }

        :host([disabled]) {
          pointer-events: none;
          opacity: 0.6;
        }

        /* Every nested selector starts with "&": Safari before 17.2 drops a nested rule that
           starts with a type selector. */
        :host([open]) {
          & [pseudo="indicator"] {
            transform: rotateX(180deg);
          }
        }

        /* Fills the host, so a wide select opens a wide panel: the panel is anchored to the button. */
        [pseudo="button"] {
          flex: 1 1 auto;
          min-inline-size: 0;
          box-sizing: border-box;
          background: var(--tp-select-button-background, var(--tp-color-white));
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          padding: var(--tp-select-button-padding, 0.25em 0.5em);

          & tp-selected-content {
            margin-inline-end: 0.5em;
          }
        }

        [pseudo="indicator"] {
          margin-inline-start: auto;
        }

        /* At least as wide as the button (--tp-popover-anchor-width), framed like a menu. */
        tp-popover {
          box-sizing: border-box;
          min-inline-size: var(--tp-select-panel-min-width, var(--tp-popover-anchor-width, auto));
          max-block-size: var(--tp-select-panel-max-height, 20em);
          overflow: auto;
          margin: 0;
          margin-block: var(--tp-select-panel-gap, 0.25em);
          padding: var(--tp-select-panel-padding, 0.25em 0);
          color: var(--tp-select-panel-text-color, var(--tp-color-contrast));
          background: var(--tp-select-panel-background, var(--tp-color-white));
          border: var(--tp-select-panel-border, 1px solid color-mix(in oklab, var(--tp-color-contrast) 20%, transparent));
          border-radius: var(--tp-select-panel-radius, 0.375em);
          box-shadow: var(--tp-select-panel-shadow, 0 0.25em 0.75em color-mix(in oklab, var(--tp-color-black) 15%, transparent));
        }
      }`;

    const documentStyles = css`
      @layer base {
        tp-select {
          ${variables}
        }
      }
    `;

    adoptDocumentStyles(documentStyles);

    return shadowStyles;
  })();

  #options = new Set<OptionElement>();
  get #popover(): PopoverElement {
    return this.shadowRoot?.querySelector("tp-popover")!;
  }
  get #combobox(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>("[role=combobox]");
  }

  /** The options the keyboard reaches: the enabled ones, in document order. */
  get #navigableOptions(): OptionElement[] {
    return [...this.#options]
      .filter(option => !option.disabled)
      .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  }

  /** The option the keyboard points at while the listbox is open; read by `<tp-option>`. */
  readonly [ACTIVE_OPTION] = signal<OptionElement | null>(null);

  /**
   * Whether the active option is shown, like `:focus-visible`: a key press on the combobox shows it,
   * a pointer press or move hides it, and closing the listbox resets it. Read by `<tp-option>`.
   */
  readonly [ACTIVE_VISIBLE] = signal(false);

  /** The selection the user made last (by mouse or keyboard); a `change` to it is user-initiated. */
  #userSelection: WeakRef<OptionElement>[] | null = null;

  /** Characters typed for type-ahead, cleared after {@link SelectKeyboard.TYPEAHEAD_TIMEOUT}. */
  #typeahead = "";
  #typeaheadDebouncer = Symbol("tpselect:typeaheadDebouncer");

  /** Host `aria-label`, forwarded to the combobox. */
  @property({ attribute: "aria-label" })
  private hostLabel: string | null = null;

  /** Host `aria-labelledby`, forwarded to the combobox and the listbox. */
  @property({ attribute: "aria-labelledby" })
  private hostLabelledBy: string | null = null;

  /** Host `aria-describedby`, forwarded to the combobox. */
  @property({ attribute: "aria-describedby" })
  private hostDescribedBy: string | null = null;

  /**
   * Host `aria-invalid`, forwarded to the combobox. The host attribute is the
   * source (e.g. a form field sets it while it shows its error), not the
   * element's own validity.
   */
  @property({ attribute: "aria-invalid" })
  private hostInvalid: string | null = null;

  /**
   * Provides this `<tp-select>` instance to descendants via `@lit/context`,
   * so consumers (e.g. `<tp-selected-content>`) can find it across any
   * number of shadow DOM boundaries — not just light-DOM ancestors.
   */
  @provide({ context: selectContext })
  readonly self: SelectElement = this;

  readonly selectedOptions = signal<WeakRef<OptionElement>[]>([]);

  #lastSetValue: string | null = null;
  #assignValueDebouncer = Symbol("tpselect:assignValueDebouncer");
  readonly #value = computed(() =>
    this.selectedOptions
      .get()
      .map((ref) => ref.deref()?.value ?? "")
      .filter(Boolean)
      .join(","),
  );
  @property({ type: String, reflect: true, noAccessor: true })
  get value(): string {
    return this.#value.get();
  }
  set value(next: string | null) {
    this.#lastSetValue = next ?? "";
    debounceWithKey(this.#assignValueDebouncer, this.#assignValue, 10, this);
  }

  readonly #placeholder = signal("Select an option");
  @property({ type: String, reflect: true, noAccessor: true })
  get placeholder(): string {
    return this.#placeholder.get();
  }
  set placeholder(next: string) {
    this.#signalSetter(this.#placeholder, "placeholder", next);
  }

  /**
   * Maximum number of options that can be selected at once.
   *
   * Defaults to `1` (single-select). Any positive integer enables
   * multi-select up to that many entries. Use the literal string
   * `"infinite"` in HTML to allow an unbounded
   * selection — the converter normalises it to `Number.POSITIVE_INFINITY`.
   *
   * When the limit is reached and a new option is selected, the oldest
   * entry in `selectedOptions` is dropped (FIFO) so the new selection can
   * fit. Setting `max` to a smaller number trims the current selection
   * down to size from the end.
   */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value): number => {
        if (value === null || value === undefined || value === "") return 1;

        const trimmed = String(value).trim().toLowerCase();

        if (trimmed === "infinite") return Number.POSITIVE_INFINITY;

        const parsed = Number(trimmed);
        return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
      },
      toAttribute: (value: number): string => {
        if (!Number.isFinite(value)) return "infinite";
        return String(value);
      },
    },
  })
  max: number = 1;

  /**
   * Minimum number of options that must remain selected.
   *
   * Defaults to `0` (no lower bound). When the current selection size is at
   * or below `min`, calls to {@link deselectOption} (and the click-driven
   * toggle inside the popover) become no-ops, so the user can't drop below
   * the floor by interacting with the control. Programmatic writes to
   * `value` and `selectedOptions` are not policed — `min` is purely an
   * interaction guard.
   */
  @property({
    type: Number,
    reflect: true,
    converter: {
      fromAttribute: (value): number => {
        if (value === null || value === undefined || value === "") return 0;
        const parsed = Number(String(value).trim());
        return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
      },
      toAttribute: (value: number): string => String(value),
    },
  })
  min: number = 0;

  /** Form field name. Submitted with the owning `<form>`. */
  @property({ type: String, reflect: true })
  name: string | null = null;

  /** When true, the element is non-interactive and excluded from form submission. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** When true, an empty selection makes the element invalid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  required = false;

  @property({ type: Boolean, reflect: true })
  open = false;

  readonly #internals: ElementInternals;
  /** Initial `value` captured at construction so `formResetCallback` can restore it. */
  #initialValue = "";
  /**
   * Last `value` for which a `change` event was emitted (or considered for
   * emission). `null` means "no sync has happened yet" — used to suppress
   * the very first `willUpdate` so we don't emit a phantom change on mount.
   */
  #lastEmittedValue: string | null = null;

  constructor() {
    super();
    this.#internals = this.attachInternals();
  }

  /** Live `ElementInternals` (validity, form, labels, etc.). */
  get internals(): ElementInternals {
    return this.#internals;
  }

  /** Owning `<form>` element, or `null` when not associated. */
  get form(): HTMLFormElement | null {
    return this.#internals.form;
  }

  /** Native validity state of this control. */
  get validity(): ValidityState {
    return this.#internals.validity;
  }

  get validationMessage(): string {
    return this.#internals.validationMessage;
  }

  get willValidate(): boolean {
    return this.#internals.willValidate;
  }

  checkValidity(): boolean {
    return this.#internals.checkValidity();
  }

  reportValidity(): boolean {
    return this.#internals.reportValidity();
  }

  protected override createRenderRoot(): ShadowRoot {
    const root = super.createRenderRoot() as ShadowRoot;

    root.adoptedStyleSheets = [
      ...root.adoptedStyleSheets,
      PopoverElement.styles.styleSheet!,
      SelectedContentElement.styles.styleSheet!,
      OptionElement.styles.styleSheet!,
    ];

    return root;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#initialValue = this.value;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
  }

  protected override render(): unknown {
    const name = this.#accessibleName();

    return html`
      <div pseudo="button" part="button"
        role="combobox"
        tabindex=${this.disabled ? nothing : "0"}
        aria-haspopup="listbox"
        aria-controls="listbox"
        aria-expanded=${this.open ? "true" : "false"}
        aria-disabled=${this.disabled ? "true" : nothing}
        aria-required=${this.required ? "true" : nothing}
        aria-label=${name ?? nothing}
        aria-invalid=${this.hostInvalid ?? nothing}
        .ariaDescribedByElements=${SelectElement.referenced(this, this.hostDescribedBy)}
        .ariaActiveDescendantElement=${this.open ? this[ACTIVE_OPTION].get() : null}
        @keydown=${this.#handleKeydown}
        @pointerdown=${this.#hideActive}
        @focus=${this.#handleFocus}>
        <slot name="button">
          <tp-selected-content part="selected-content"></tp-selected-content>
          <slot name="indicator">
            <span part="indicator" pseudo="indicator" aria-hidden="true">▾</span>
          </slot>
        </slot>
      </div>
      <tp-popover
        id="listbox"
        role="listbox"
        aria-multiselectable=${this.max > 1 ? "true" : nothing}
        aria-label=${name ?? nothing}
        position="start to start / bottom"
        target="[pseudo=button]"
        @mousedown=${this.#handlePopoverPress}
        @pointerdown=${this.#hideActive}
        @pointermove=${this.#handlePopoverPointerMove}
        @click=${this.#handlePopoverClick}
        @toggle=${this.#handlePopoverToggle}
        part="popover">
        <slot name="popover">
          <slot></slot>
        </slot>
      </tp-popover>
    `;
  }

  protected override updated(changed: Map<string, unknown>): void {
    super.updated(changed);
    if (changed.has("max") && Number.isFinite(this.max)) {
      const current = this.selectedOptions.get();
      if (current.length > this.max) {
        this.selectedOptions.set(current.slice(current.length - this.max));
      }
    }
  }

  /**
   * Keep `ElementInternals` in sync with the current value and validity.
   * Reading `this.value` here transitively reads `selectedOptions`, so the
   * `SignalWatcher` base auto-tracks it and re-runs `willUpdate` whenever
   * the selection changes — no `updateEffect` (and no microtask race) needed.
   */
  protected override willUpdate(_changed: Map<string, unknown>): void {
    this.#syncForm();
    this.#dispatchChange();
  }

  // -- Form-associated callbacks ------------------------------------------

  formResetCallback(): void {
    this.value = this.#initialValue;
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  formStateRestoreCallback(state: File | string | FormData | null): void {
    if (state == null) {
      this.value = "";
      return;
    }
    if (typeof state === "string") {
      this.value = state;
      return;
    }
    if (state instanceof FormData) {
      const values: string[] = [];
      state.forEach((v) => {
        if (typeof v === "string") values.push(v);
      });
      this.value = values.join(",");
    }
  }

  /**
   * Push the current selection into `ElementInternals`. Single-select forms
   * report a string; multi-select forms report a `FormData` with one entry
   * per selected value (so the form serialises the same way as a native
   * `<select multiple>`). Also updates validity for `required`.
   */
  #syncForm(): void {
    const values = this.value === "" ? [] : this.value.split(",");
    if (this.max === 1) {
      this.#internals.setFormValue(values[0] ?? "");
    } else {
      const fd = new FormData();
      const fieldName = this.name ?? "";
      for (const v of values) fd.append(fieldName, v);
      this.#internals.setFormValue(fd);
    }
    if (this.required && values.length === 0) {
      this.#internals.setValidity({ valueMissing: true }, "Please select an option.");
    } else {
      this.#internals.setValidity({});
    }
  }

  /**
   * Dispatch a `SelectChangeEvent` when the joined value has actually
   * changed. Suppresses the very first sync so consumers don't see a
   * phantom `change` on mount (matches native `<select>` behavior).
   */
  #dispatchChange(): void {
    const current = this.value;

    if (current === this.#lastEmittedValue) return;

    const isInitialSync = this.#lastEmittedValue === null;
    this.#lastEmittedValue = current;

    if (isInitialSync) return;

    const selection = this.selectedOptions.get();
    const selectedOptions = selection
      .map(ref => ref.deref())
      .filter(Boolean) as OptionElement[];

    this.dispatchEvent(new SelectChangeEvent({
      value: current,
      selectedOptions,
      userInitiated: selection === this.#userSelection,
    }));
  }

  selectOption(option: OptionElement): void {
    const current = this.selectedOptions.get();
    if (current.find(ref => ref.deref() === option)) return;

    const next = [...current, new WeakRef(option)];
    const trimmed = next.length > this.max
      ? next.slice(next.length - this.max)
      : next;
    this.selectedOptions.set(trimmed);
  }

  deselectOption(option: OptionElement): void {
    const current = this.selectedOptions.get();
    const optionRef = current.find(ref => ref.deref() === option);
    if (!optionRef) return;
    if (current.length <= this.min) return;
    this.selectedOptions.set(current.filter(ref => ref !== optionRef));
  }

  toggleOption(option: OptionElement): void {
    const ref = this.selectedOptions.get().find(ref => ref.deref() === option);

    if (ref) {
      this.deselectOption(option);
    } else {
      this.selectOption(option);
    }
  }

  /**
   * Open, close, or toggle the dropdown popover.
   *
   * Overrides the native {@link HTMLElement.togglePopover} so callers can
   * drive the select from outside without reaching into the shadow DOM.
   * `<tp-select>` itself is not the popover element — the actual popover
   * lives inside its shadow root — so the call is delegated to the inner
   * `<tp-popover>`.
   *
   * @param options Same shape as the native API: pass `true` to force open,
   *   `false` to force close, or a `{ force }` options bag. Omit to toggle
   *   between the two states.
   * @returns `true` if the popover ends up open, `false` otherwise (matching
   *   the native return value). Returns `false` early if the inner popover
   *   isn't reachable yet (for example, before the first render).
   *
   * @example
   * ```ts
   * const select = document.querySelector('tp-select');
   * select.togglePopover();      // toggle
   * select.togglePopover(true);  // force open
   * select.togglePopover(false); // force close
   * ```
   */
  override togglePopover(): boolean {
    return this.#popover.togglePopover();
  }

  /**
   * Close the dropdown popover.
   *
   * Overrides the native {@link HTMLElement.hidePopover} so callers can
   * close the select from outside without reaching into the shadow DOM.
   * `<tp-select>` itself is not the popover element — the actual popover
   * lives inside its shadow root — so the call is delegated to the inner
   * `<tp-popover>`.
   *
   * No-op if the popover is already closed.
   *
   * @example
   * ```ts
   * document.querySelector('tp-select').hidePopover();
   * ```
   */
  override hidePopover(): void {
    this.#popover.hidePopover();
  }

  /**
   * Open the dropdown popover.
   *
   * Overrides the native {@link HTMLElement.showPopover} so callers can
   * open the select from outside without reaching into the shadow DOM.
   * `<tp-select>` itself is not the popover element — the actual popover
   * lives inside its shadow root — so the call is delegated to the inner
   * `<tp-popover>`.
   *
   * @param options Same shape as the native API (e.g. `{ source }` to set
   *   the invoker for the popover invoker relationship).
   *
   * @example
   * ```ts
   * document.querySelector('tp-select').showPopover();
   * ```
   */
  override showPopover(): void {
    this.#popover.showPopover();
  }

  [REGISTER_OPTION](option: OptionElement): void {
    this.#options.add(option);
    // A written value may name options that only arrive now.
    if (this.#lastSetValue !== null) {
      debounceWithKey(this.#assignValueDebouncer, this.#assignValue, 10, this);
    }
  }

  [UNREGISTER_OPTION](option: OptionElement): void {
    this.#options.delete(option);

    if (this[ACTIVE_OPTION].get() === option) this[ACTIVE_OPTION].set(null);

    const selectedOptions = this.selectedOptions.get();
    const optionRef = selectedOptions.find(ref => ref.deref() === option);

    if (!optionRef) return;

    this.selectedOptions.set(selectedOptions.filter(ref => ref !== optionRef));
  }

  #handlePopoverClick(e: MouseEvent): void {
    if (this.disabled) return;

    const option = sliceBefore(e.composedPath(), this)
      .find(el => SelectElement.ALLOWED_OPTION_ELEMENTS.some(allowed => el instanceof allowed)) as OptionElement | undefined;

    if (!option || option.disabled) return;

    this.#pick(option, "toggle");
  }

  /** Keeps focus on the combobox when an option (not a focusable control in the panel) is pressed. */
  #handlePopoverPress(e: MouseEvent): void {
    if (!SelectElement.pressesFocusable(e)) e.preventDefault();
  }

  /** A pointer is in use: the active option is no longer shown (until the next key press). */
  #hideActive(): void {
    this[ACTIVE_VISIBLE].set(false);
  }

  /**
   * Hovering the options hides the active option. Only real moves count: browsers also fire moves
   * with no movement when the list opens or scrolls under a resting pointer.
   */
  #handlePopoverPointerMove(e: PointerEvent): void {
    if (e.movementX || e.movementY) this.#hideActive();
  }

  #handlePopoverToggle(e: ToggleEvent): void {
    this.open = e.newState === "open";
    this[ACTIVE_VISIBLE].set(this.open && this[ACTIVE_VISIBLE].get());
    this[ACTIVE_OPTION].set(
      this.open
        ? this[ACTIVE_OPTION].get() ?? SelectKeyboard.step(this.#navigableOptions, null, "selected") ?? null
        : null,
    );
    this.dispatchEvent(new ToggleEvent("toggle", { oldState: e.oldState, newState: e.newState }));
  }

  /** `<label>`s may be added after the first render: pick them up when the combobox gets focus. */
  #handleFocus(): void {
    this.requestUpdate();
  }

  #handleKeydown(e: KeyboardEvent): void {
    if (this.disabled) return;

    const intent = SelectKeyboard.intent(e, this.open, this.#typeahead !== "");
    if (!intent) return;

    // Tab still moves focus on; every other handled key is the select's own.
    if (intent.kind !== "close" || intent.refocus) e.preventDefault();

    this[ACTIVE_VISIBLE].set(true);

    this.#perform(intent);
  }

  #perform(intent: SelectKeyIntent): void {
    const active = this[ACTIVE_OPTION].get();
    const options = this.#navigableOptions;

    switch (intent.kind) {
      case "open":
        this[ACTIVE_OPTION].set(SelectKeyboard.step(options, null, intent.to) ?? null);
        this.showPopover();
        return;
      case "move":
        this[ACTIVE_OPTION].set(SelectKeyboard.step(options, active, intent.to) ?? active);
        return;
      case "pick":
        if (active) this.#pick(active, this.max === 1 ? "select" : "toggle");
        return;
      case "pick-and-close":
        if (active && this.max === 1) this.#pick(active, "select");
        this.hidePopover();
        return;
      case "close":
        this.hidePopover();
        if (intent.refocus) this.#combobox?.focus();
        return;
      case "type":
        this.#type(intent.char, options, active);
        return;
    }
  }

  /** Extends the type-ahead query and points at (opening if needed) the option it matches. */
  #type(char: string, options: OptionElement[], active: OptionElement | null): void {
    this.#typeahead += char;
    debounceWithKey(this.#typeaheadDebouncer, () => { this.#typeahead = ""; }, SelectKeyboard.TYPEAHEAD_TIMEOUT);

    const match = SelectKeyboard.match(options, active, this.#typeahead);
    if (!match) return;

    this[ACTIVE_OPTION].set(match);
    if (!this.open) this.showPopover();
  }

  /**
   * Picks `option` for the user (mouse or keyboard): `select` keeps it selected, `toggle` flips it.
   * A user pick replaces a written value still waiting for its options, and closes the listbox
   * once the selection is full.
   */
  #pick(option: OptionElement, how: "select" | "toggle"): void {
    if (how === "select") {
      this.selectOption(option);
    } else {
      this.toggleOption(option);
    }

    this.#lastSetValue = null;
    this.#userSelection = this.selectedOptions.get();

    if (this.selectedOptions.get().length >= this.max) this.hidePopover();
  }

  /**
   * The name of the combobox and the listbox, by the host's `aria-labelledby`, `aria-label` or
   * `<label>`s (`ElementInternals.labels`), in that order. It is set as text (`aria-label` inside
   * the shadow root) rather than as element references, so checkers that do not follow
   * `ariaLabelledByElements` across shadow roots (axe-core) see it too.
   */
  #accessibleName(): string | null {
    const labelledBy = SelectElement.referenced(this, this.hostLabelledBy);

    if (labelledBy) return SelectElement.textOf(labelledBy, this);
    if (this.hostLabel) return this.hostLabel;

    return SelectElement.textOf([...this.#internals.labels] as Element[], this);
  }

  #signalSetter<T>(signal: Signal.State<T>, propName: string, newValue: T): void {
    const previous = signal.get();
    if (previous === newValue) return;
    signal.set(newValue);
    this.requestUpdate(propName, previous);
  }

  /**
   * Selects the options of the written value. The value stays pending until every one of its
   * options has registered (they may load later); a user pick drops it.
   */
  #assignValue() {
    if (this.#lastSetValue === null) return;

    const values = this.#lastSetValue.split(",").map((s) => s.trim()).filter(Boolean);
    const options = Array.from(this.#options);
    const matched = values
      .map((value) => options.find((option) => option.value === value))
      .filter((option): option is OptionElement => option !== undefined);

    if (matched.length === values.length) this.#lastSetValue = null;

    this.selectedOptions.set(matched.map((option) => new WeakRef(option)));
  }
}
