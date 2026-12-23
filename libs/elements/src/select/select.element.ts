import { provide } from "@lit/context";
import { signal } from "@lit-labs/signals";
import { css, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

import { OptionHostElement } from "./option-host-element";
import { selectContext } from "./select-context";
import { SelectedContentElement } from "./selected-content.element";
import { ACTIVE_OPTION } from "./internal-props";
import { ShadeMixerLitElement } from "../utils/shade-mixer-lit-element";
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


/**
 * `<tp-select>` &mdash; a form-associated selectbox of `<tp-option>`s in a popover: a single select, or a
 * multi-select with `max` (a number, or `infinite`). `placeholder` shows while nothing is selected, and
 * the `button` slot replaces the trigger's content.
 */
@customElement("tp-select")
export class SelectElement extends OptionHostElement {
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

  protected override get listbox(): PopoverElement {
    return this.renderRoot.querySelector<PopoverElement>("tp-popover")!;
  }

  protected override get selectionMax(): number {
    return this.max;
  }

  protected override get selectionMin(): number {
    return this.min;
  }

  /**
   * Provides this `<tp-select>` instance to descendants via `@lit/context`,
   * so consumers (e.g. `<tp-selected-content>`) can find it across any
   * number of shadow DOM boundaries — not just light-DOM ancestors.
   */
  @provide({ context: selectContext })
  readonly self: SelectElement = this;

  readonly #placeholder = signal("Select an option");
  @property({ type: String, reflect: true, noAccessor: true })
  get placeholder(): string {
    return this.#placeholder.get();
  }
  set placeholder(next: string) {
    this.signalSetter(this.#placeholder, "placeholder", next);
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

  protected override createRenderRoot(): ShadowRoot {
    const root = super.createRenderRoot();

    root.adoptedStyleSheets = [
      ...root.adoptedStyleSheets,
      PopoverElement.styles.styleSheet!,
      SelectedContentElement.styles.styleSheet!,
    ];

    return root;
  }

  protected override render(): unknown {
    const name = this.accessibleName();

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
        @keydown=${this.handleKeydown}
        @pointerdown=${this.hideActive}
        @focus=${this.handleFocus}>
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
        @mousedown=${this.handleListboxPress}
        @pointerdown=${this.hideActive}
        @pointermove=${this.handleListboxPointerMove}
        @click=${this.handleListboxClick}
        @toggle=${this.handleListboxToggle}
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
      const current = this.chosen.get();
      if (current.length > this.max) {
        this.chosen.set(current.slice(current.length - this.max));
      }
    }
  }
}
