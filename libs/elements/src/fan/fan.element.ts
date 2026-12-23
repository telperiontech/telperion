import { provide } from "@lit/context";
import { html, nothing } from "lit";
import { property } from "lit/decorators.js";
import { type LogicalAxis, LogicalAxes } from "@telperion/dom-utils/event/logical-axes";
import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

import { ACTIVE_OPTION, SCROLLS_ACTIVE_OPTION } from "../select/internal-props";
import { OptionHostElement } from "../select/option-host-element";
import type { OptionElement } from "../select/option.element";
import { type SelectedContentSource, selectContext } from "../select/select-context";
import { SelectedContentElement } from "../select/selected-content.element";
import { type FanBox, type FanInsets, type FanPoint, FanPosition } from "./fan-position";
import { fanDocumentStyles, fanStyles } from "./fan.styles";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A form-associated single select that folds like a hand fan: closed, it shows only the selected
     * option; opened, the other options spread out around it while it stays in place; once one is
     * picked, the strip slides the new one into place and folds up again.
     *
     * Holds the same `<tp-option>`s as `<tp-select>`. It always has a selection: with no `value`, or
     * when the selected option goes away, the first enabled option is selected. Without any option it
     * is an empty, disabled trigger (fill the `empty` slot to show something) and stays out of the
     * form.
     *
     * The options run along the `axis` (`inline` by default, `block` to stack them), which follows the
     * writing mode and direction like CSS logical properties. When the open strip would pass an edge of
     * the viewport, it slides along until it fits.
     *
     * @example
     * ```html
     * <tp-fan name="size" aria-label="Size">
     *   <tp-option value="s">S</tp-option>
     *   <tp-option value="m">M</tp-option>
     *   <tp-option value="l">L</tp-option>
     * </tp-fan>
     * ```
     *
     * Accessibility follows the WAI-ARIA APG "select-only combobox" pattern, like `<tp-select>`: the
     * trigger is `role="combobox"` and the strip `role="listbox"` (with `aria-orientation`). Focus
     * stays on the trigger; the arrow keys along the axis, `Home`, `End` and type-ahead move the
     * active option, `Enter` / `Space` open and pick, `Escape` and `Tab` close. Name it with
     * `<label for>`, a wrapping `<label>`, `aria-label` or `aria-labelledby` on the host.
     *
     * @attr value    - The `value` of the selected `<tp-option>`.
     * @attr axis     - `inline` (default): the options run along the line; `block`: they stack.
     * @attr name     - Form field name.
     * @attr disabled - Non-interactive; excluded from form submission.
     * @attr required - Without any option, `valueMissing`.
     * @attr open     - Reflects whether the options are spread out (read-only).
     * @attr color    - Palette token from the shared shade-mixer system (`primary`, `secondary`, …);
     *                  drives the selection tint. Inherited from `ShadeMixerLitElement`.
     * @attr shade    - `0`–`1000` (default `500`): lightens or darkens `color`. Inherited from
     *                  `ShadeMixerLitElement`.
     *
     * @slot       - The `<tp-option>`s.
     * @slot empty - Shown in the trigger while there is no option.
     *
     * @csspart trigger                 - The combobox, the size of the selected option.
     * @csspart strip                   - The listbox popover holding the options.
     * @csspart selected-content-option - The copy of the selected option shown in the trigger.
     *
     * @cssprop [--tp-fan-background=var(--tp-color-white)] - Background of the trigger and the strip.
     * @cssprop [--tp-fan-border-width=1px] - Border width of the trigger and the strip.
     * @cssprop [--tp-fan-border-color=color-mix(in oklab, var(--tp-color-contrast) 20%, transparent)] - Border color.
     * @cssprop [--tp-fan-radius=0.375em] - Corner radius of the trigger and the strip.
     * @cssprop [--tp-fan-shadow=0 0.25em 0.75em color-mix(in oklab, var(--tp-color-black) 15%, transparent)] - Shadow of the open strip.
     * @cssprop [--tp-fan-option-padding=0.25em 0.75em] - Padding of each option.
     * @cssprop [--tp-fan-option-size=auto] - Size of each option along the axis: `auto` (each its own), `1fr` (all as large as the largest) or a length.
     * @cssprop --tp-fan-selection-color - Background of the selected option; defaults to `color` faded to `--tp-fan-selection-percent`.
     * @cssprop [--tp-fan-selection-percent=15%] - Strength of the selection tint.
     * @cssprop [--tp-fan-selection-contrast-color=currentColor] - Text color of the selected option.
     * @cssprop [--tp-fan-duration=200ms] - Length of the opening and closing animation (none with `prefers-reduced-motion`).
     * @cssprop [--tp-fan-easing=ease-out] - Timing function of the animation.
     *
     * @fires change - {@link SelectChangeEvent} when the selected option changes (not when the first
     *                 options arrive). `userInitiated` tells a pick from a programmatic change.
     * @fires toggle - `ToggleEvent` (does not bubble) when the options spread out or fold up.
     * @fires tp-value-settle - `Event` (does not bubble) once the value has settled, its own fallback
     *                          to the first option included: a form binding reads `value` on it.
     */
    "tp-fan": FanElement;
  }
}

/**
 * `<tp-fan>` &mdash; a form-associated single select of `<tp-option>`s that folds like a hand fan: closed it
 * shows the selected option, opened the others spread out around it along `axis` (`inline` or `block`). It
 * always has a selection.
 */
export class FanElement extends OptionHostElement {
  static override styles = (() => {
    adoptDocumentStyles(fanDocumentStyles);

    return fanStyles;
  })();

  /** The box of an element in viewport coordinates. */
  private static box(element: Element): FanBox {
    const { x, y, width, height } = element.getBoundingClientRect();

    return { x, y, width, height };
  }

  /** Custom properties the styles read: the clip down to the selected option, and the closed translation. */
  private static closedProperties(clip: FanInsets, translate: FanPoint): Record<string, string> {
    return {
      "--tp-fan-calc-clip-top": `${clip.top}px`,
      "--tp-fan-calc-clip-right": `${clip.right}px`,
      "--tp-fan-calc-clip-bottom": `${clip.bottom}px`,
      "--tp-fan-calc-clip-left": `${clip.left}px`,
      "--tp-fan-calc-closed-translate": `${translate.x}px ${translate.y}px`,
    };
  }

  /** Calls `place` whenever `view` scrolls (anywhere inside it) or resizes, until the returned controller aborts. */
  private static follow(view: Window, place: () => void): AbortController {
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };

    view.addEventListener("scroll", place, options);
    view.addEventListener("resize", place, options);

    return controller;
  }

  /**
   * The box inside an element's border, in viewport coordinates: whatever its content overflows to.
   * From the computed border widths, not `clientLeft` / `clientWidth`, which are rounded: at a
   * fractional device pixel ratio a 1px border can be drawn 2/3px wide, and the strip would land a
   * third of a pixel off the trigger, its border showing beside the strip's.
   */
  private static innerBox(element: Element): FanBox {
    const { x, y, width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const [top, right, bottom, left] = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth]
      .map(parseFloat);

    return { x: x + left, y: y + top, width: width - left - right, height: height - top - bottom };
  }

  /** Custom properties the styles read: the size of the trigger, its own without a box. */
  private static sizeProperties(box: FanBox | null): Record<string, string> {
    return {
      "--tp-fan-calc-width": box ? `${box.width}px` : "auto",
      "--tp-fan-calc-height": box ? `${box.height}px` : "auto",
    };
  }

  /** Sets custom properties on an element. */
  private static setProperties(element: HTMLElement, properties: Record<string, string>): void {
    Object.entries(properties).forEach(([name, value]) => element.style.setProperty(name, value));
  }

  /** `inline` (default): the options run along the line; `block`: they stack. */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value): LogicalAxis => value === "block" ? "block" : "inline",
    },
  })
  axis: LogicalAxis = "inline";

  /** The options are laid out in a strip, not a scrolling list: the active one stays where it is. */
  override readonly [SCROLLS_ACTIVE_OPTION] = false;

  /** Mirrored by the `<tp-selected-content>` in the trigger. There is always a selection: no placeholder. */
  @provide({ context: selectContext })
  protected readonly selectedContent: SelectedContentSource = { selectedOptions: this.selectedOptions, placeholder: "" };

  /** Where the strip sits since it opened; the closing strip moves from there. */
  #origin: FanPoint = { x: 0, y: 0 };

  /** Ends following the page while the strip is open. */
  #follow: AbortController | null = null;

  /**
   * Measures the selected option, whose size the trigger takes: an explicit size, so that it animates
   * when another option of another size is selected. Made on connect: there is none in Node.
   */
  #sizer: ResizeObserver | null = null;

  /** The option {@link #sizer} measures. */
  #sized: OptionElement | null = null;

  protected override get listbox(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>("[part=strip]")!;
  }

  protected override get optionAxis(): LogicalAxis {
    return this.axis;
  }

  /** The selected option cannot be deselected: picking it again only folds the strip. */
  protected override get selectionMin(): number {
    return 1;
  }

  /** Before the first options arrive, the value is empty: the first one after that is no change. */
  protected override get emptyValueIsUnset(): boolean {
    return true;
  }

  /** It picks its first option itself: a form binding takes the value it settles on. */
  protected override get announcesSettledValue(): boolean {
    return true;
  }

  /** Without any option there is no value, and the field stays out of the form. */
  protected override formValueOf(values: readonly string[]): string | null {
    return values[0] ?? null;
  }

  /** The chosen option, else the first enabled one, else the first one: never empty while there are options. */
  protected override resolveSelection(chosen: readonly WeakRef<OptionElement>[]): readonly WeakRef<OptionElement>[] {
    return [...chosen.map(ref => ref.deref()), ...this.navigableOptions, ...this.registeredOptions]
      .filter((option): option is OptionElement => option !== undefined)
      .slice(0, 1)
      .map(option => new WeakRef(option));
  }

  get #trigger(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>("[part=trigger]");
  }

  get #anchor(): Element | null {
    return this.renderRoot.querySelector("tp-selected-content");
  }

  get #selected(): OptionElement | undefined {
    return this.selectedOptions.get()[0]?.deref();
  }

  /** Spreads the options out from the selected one. No-op without options or while disabled. */
  override showPopover(): void {
    if (this.disabled || !this.#anchor || !this.#selected) return;

    this.#placeOpening();
    // `source` makes the trigger the invoker: pressing it does not light-dismiss the strip.
    (this.listbox.showPopover as (options?: { source?: HTMLElement }) => void)({ source: this.#trigger ?? undefined });
  }

  /** Folds the strip up onto the selected option. */
  override hidePopover(): void {
    this.#placeClosing();
    super.hidePopover();
  }

  override togglePopover(): boolean {
    if (this.listbox.matches(":popover-open")) {
      this.hidePopover();
    } else {
      this.showPopover();
    }

    return this.listbox.matches(":popover-open");
  }

  protected override createRenderRoot(): ShadowRoot {
    const root = super.createRenderRoot();

    root.adoptedStyleSheets = [...root.adoptedStyleSheets, SelectedContentElement.styles.styleSheet!];

    return root;
  }

  protected override render(): unknown {
    const name = this.accessibleName();
    const empty = this.registeredOptions.length === 0;
    const inactive = this.disabled || empty;
    // Along which physical direction the axis runs, for screen readers' arrow-key hints.
    const horizontal = LogicalAxes.of(this, 1, 0)[this.axis] !== 0;

    return html`
      <div part="trigger"
        role="combobox"
        tabindex=${inactive ? nothing : "0"}
        aria-haspopup="listbox"
        aria-controls="listbox"
        aria-expanded=${this.open ? "true" : "false"}
        aria-disabled=${inactive ? "true" : nothing}
        aria-required=${this.required ? "true" : nothing}
        aria-label=${name ?? nothing}
        aria-invalid=${this.hostInvalid ?? nothing}
        .ariaDescribedByElements=${FanElement.referenced(this, this.hostDescribedBy)}
        .ariaActiveDescendantElement=${this.open ? this[ACTIVE_OPTION].get() : null}
        @keydown=${this.handleKeydown}
        @pointerdown=${this.hideActive}
        @focus=${this.handleFocus}
        @click=${this.togglePopover}>
        ${empty
          ? html`<slot name="empty"></slot>`
          : html`<tp-selected-content></tp-selected-content>`}
      </div>
      <div part="strip"
        id="listbox"
        role="listbox"
        popover="auto"
        aria-orientation=${horizontal ? "horizontal" : "vertical"}
        aria-label=${name ?? nothing}
        @mousedown=${this.handleListboxPress}
        @pointerdown=${this.hideActive}
        @pointermove=${this.handleListboxPointerMove}
        @click=${this.handleListboxClick}
        @toggle=${this.handleListboxToggle}>
        <slot></slot>
      </div>
    `;
  }

  /** Follows the page (scrolling, resizing) while the strip is open, so it stays on the trigger. */
  protected override handleListboxToggle(e: ToggleEvent): void {
    super.handleListboxToggle(e);

    this.#follow?.abort();
    this.#follow = this.open ? FanElement.follow(window, () => this.#placeOpening()) : null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#sizer = new ResizeObserver(() => this.#sizeTrigger());
    // Runs after each update in which the selection changed; disposed on disconnect.
    this.updateEffect(() => this.#measure(this.#selected ?? null));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#follow?.abort();
    this.#follow = null;
    this.#sizer?.disconnect();
    this.#sizer = null;
    this.#sized = null;
  }

  /** Measures `selected` from now on, and the trigger takes its size. */
  #measure(selected: OptionElement | null): void {
    [this.#sized].filter(option => option !== null).forEach(option => this.#sizer?.unobserve(option));
    [selected].filter(option => option !== null).forEach(option => this.#sizer?.observe(option));
    this.#sized = selected;
    this.#sizeTrigger();
  }

  /** Gives the trigger the size of the selected option, or its own without one. */
  #sizeTrigger(): void {
    const trigger = this.#trigger;
    const box = this.#sized ? FanElement.box(this.#sized) : null;

    if (!trigger) return;

    FanElement.setProperties(trigger, FanElement.sizeProperties(box));
  }

  /**
   * Where the anchor ends up once the trigger has taken the size of `selected`: the folding strip
   * goes there, however the layout moves the trigger as it resizes (centred, at the end of a line, …).
   * Gives the trigger that size for a moment, without transitions, and puts the current one back.
   */
  #landing(trigger: HTMLElement, selected: OptionElement): FanBox {

    const current = Object.fromEntries(
      Object.keys(FanElement.sizeProperties(null)).map(name => [name, trigger.style.getPropertyValue(name) || "auto"]),
    );

    trigger.toggleAttribute("data-placing", true);
    FanElement.setProperties(trigger, FanElement.sizeProperties(FanElement.box(selected)));

    const landing = FanElement.innerBox(trigger);

    FanElement.setProperties(trigger, current);
    // Applies the size back before the transitions come on again.
    trigger.getBoundingClientRect();
    trigger.toggleAttribute("data-placing", false);

    return landing;
  }

  /**
   * Places the strip so that the selected option covers the trigger, and the slide that fits the open
   * strip in the viewport. It jumps there, without animation: the opening animates from that place.
   */
  #placeOpening(): void {
    const trigger = this.#trigger;
    const selected = this.#selected;

    if (!this.#anchor || !trigger || !selected) return;

    const strip = this.listbox;
    const { documentElement } = document;
    const opening = FanPosition.open(
      FanElement.innerBox(trigger),
      FanElement.box(strip),
      FanElement.box(selected),
      { width: documentElement.clientWidth, height: documentElement.clientHeight },
    );

    this.#origin = opening.origin;

    strip.toggleAttribute("data-placing", true);
    FanElement.setProperties(strip, {
      ...FanElement.closedProperties(opening.clip, { x: 0, y: 0 }),
      "--tp-fan-calc-open-translate": `${opening.shift.x}px ${opening.shift.y}px`,
      "--tp-fan-calc-left": `${opening.origin.x}px`,
      "--tp-fan-calc-top": `${opening.origin.y}px`,
    });
    // Applies the jump before the animation may start.
    strip.getBoundingClientRect();
    strip.toggleAttribute("data-placing", false);
  }

  /** Where the folding strip goes: the selected option (perhaps just picked) back onto the trigger. */
  #placeClosing(): void {
    const trigger = this.#trigger;
    const selected = this.#selected;

    if (!this.#anchor || !trigger || !selected || !this.listbox.matches(":popover-open")) return;

    const strip = this.listbox;
    const closing = FanPosition.close(this.#landing(trigger, selected), this.#origin, FanElement.box(strip), FanElement.box(selected));

    FanElement.setProperties(strip, FanElement.closedProperties(closing.clip, closing.translate));
  }
}

if (!customElements.get("tp-fan")) customElements.define("tp-fan", FanElement);
