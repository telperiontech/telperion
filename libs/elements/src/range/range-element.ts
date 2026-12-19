import { html, LitElement, type PropertyValues } from "lit";
import { property } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";

import { RangeKeyboard } from "./range-keyboard";
import { RangeValue, type RangeBounds } from "./range-value";
import { rangeStyles } from "./range.styles";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A form-associated slider for a number between `min` and `max`.
     *
     * @example
     * <label>Volume <tp-range name="volume" value="40"></tp-range></label>
     */
    "tp-range": RangeElement;
  }
}

/**
 * `<tp-range>` &mdash; a form-associated slider for a number between `min` and `max`, like
 * `<input type="range">` with parts to style.
 *
 * It is the slider itself (`role="slider"` with `aria-valuenow`, `-valuemin`, `-valuemax` through
 * `ElementInternals`), named by its `<label>`, `aria-label` or `aria-labelledby`. It takes part in forms like
 * a native control: its `name` and `value` are submitted, `form.reset()` restores the `value` attribute,
 * a disabled `<fieldset>` disables it, and the browser restores it on back and forward navigation.
 *
 * The value is clamped to `min`–`max` and snapped to `step`, rounded to the decimals of `min` and `step`
 * (`0.1 + 0.2` is `0.3`). Like a native range it always has a value: the middle when none was set.
 *
 * Pointer: press anywhere on the track and drag. Keyboard: Arrow keys one step, Page Up / Page Down a tenth
 * of the range, Home / End to `min` / `max`. It fires `input` while the value changes and `change` when
 * the user is done (on release, or with each key press), as native controls do.
 *
 * @element tp-range
 *
 * @attr {number} [value] - The value; also the default `form.reset()` goes back to. The middle when unset.
 * @attr {number} [min=0] - The lowest value.
 * @attr {number} [max=100] - The highest value.
 * @attr {number} [step=1] - The step values snap to, counted from `min`.
 * @attr {string} name - The name the value is submitted under.
 * @attr {boolean} [disabled=false] - Disables the slider.
 *
 * @fires input - While the value changes, by pointer or keyboard. Bubbles and crosses shadow roots.
 * @fires change - When the user is done changing the value: on release, or with each key press. Bubbles.
 *
 * @csspart track - The whole track; carries `--tp-range-fill`.
 * @csspart progress - The track from `min` up to the value.
 * @csspart thumb - The handle at the value.
 *
 * @cssprop --tp-range-fill - Read-only: how far the value is along the track, as a percentage. Set on the track, so the parts can use it.
 * @cssprop --tp-range-color - Color of the progress and the thumb. Defaults to `--tp-color-primary`, then a blue.
 * @cssprop --tp-range-track-color - Color of the track. Defaults to `currentColor` at 20%.
 * @cssprop --tp-range-track-size - Thickness of the track. Defaults to `0.25em`.
 * @cssprop --tp-range-thumb-size - Size of the thumb, and the height of the element. Defaults to `1em`.
 *
 * @example
 * ```html
 * <label>Opacity <tp-range name="opacity" min="0" max="1" step="0.05" value="0.8"></tp-range></label>
 * ```
 */
export class RangeElement extends LitElement {
  static formAssociated = true;
  static override styles = rangeStyles;

  /** The lowest value. */
  @property({ type: Number }) min = 0;

  /** The highest value. */
  @property({ type: Number }) max = 100;

  /** The step values snap to, counted from `min`. */
  @property({ type: Number }) step = 1;

  /** The name the value is submitted under. */
  @property({ reflect: true }) name: string | null = null;

  /** Disables the slider. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  /**
   * Turns the value into the text screen readers say (`aria-valuetext`), e.g. `value => \`${value}%\``.
   * Without it they say the number.
   */
  @property({ attribute: false }) format: ((value: number) => string) | undefined;

  readonly #internals = this.attachInternals();

  /** The value as written, before it is clamped and snapped */
  #written = NaN;

  /** The pointer dragging the thumb and the value when its drag began, to tell on release whether it changed */
  #drag: { readonly pointerId: number; readonly from: number } | undefined;

  constructor() {
    super();

    this.#internals.role = "slider";
    this.#internals.ariaOrientation = "horizontal";
    this.addEventListener("keydown", this.#onKeydown);
    this.addEventListener("pointerdown", this.#onPointerdown);
    this.addEventListener("pointermove", this.#onPointermove);
    this.addEventListener("pointerup", this.#onPointerup);
    this.addEventListener("pointercancel", this.#onPointerup);
  }

  /** The value: clamped to `min`–`max` and snapped to `step`; the middle when none was set */
  @property({ type: Number })
  get value(): number {
    return RangeValue.sanitize(this.#written, this.bounds);
  }

  set value(value: number) {
    const old = this.value;

    this.#written = value;
    this.requestUpdate("value", old);
  }

  /** `min`, `max` and `step`, with the native defaults for what is not a number */
  get bounds(): RangeBounds {
    return RangeValue.bounds(this.min, this.max, this.step);
  }

  /** Live `ElementInternals` (validity, form, labels). */
  get internals(): ElementInternals {
    return this.#internals;
  }

  /** The owning `<form>`, or `null`. */
  get form(): HTMLFormElement | null {
    return this.#internals.form;
  }

  /** The `<label>`s of the slider. */
  get labels(): NodeList {
    return this.#internals.labels;
  }

  get validity(): ValidityState {
    return this.#internals.validity;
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

  /** Moves the value `count` steps up (down for a negative count), as the arrow keys do. Fires no events. */
  stepUp(count = 1): void {
    this.value = this.value + count * this.bounds.step;
  }

  /** Moves the value `count` steps down, as the arrow keys do. Fires no events. */
  stepDown(count = 1): void {
    this.stepUp(-count);
  }

  formResetCallback(): void {
    this.value = Number(this.getAttribute("value") ?? NaN);
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  formStateRestoreCallback(state: File | string | FormData | null): void {
    this.value = Number(state);
  }

  protected override willUpdate(_changed: PropertyValues<this>): void {
    const value = this.value;
    const { min, max } = this.bounds;

    this.#internals.setFormValue(String(value));
    this.#internals.ariaValueNow = String(value);
    this.#internals.ariaValueMin = String(min);
    this.#internals.ariaValueMax = String(max);
    this.#internals.ariaValueText = this.format?.(value) ?? null;
    this.#internals.ariaDisabled = this.disabled ? "true" : null;
    RangeElement.#focusable(this, !this.disabled);
  }

  protected override render(): unknown {
    const fill = `${RangeValue.fraction(this.value, this.bounds) * 100}%`;

    return html`<div part="track" style=${styleMap({ "--tp-range-fill": fill })}>
      <div part="progress"></div>
      <div part="thumb"></div>
    </div>`;
  }

  /** Sets the value the user chose, and fires `input` when that changed it; returns whether it did */
  #choose(value: number): boolean {
    const before = this.value;

    this.value = value;

    const changed = this.value !== before;

    if (changed) this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));

    return changed;
  }

  #change(): void {
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #onKeydown = (event: KeyboardEvent): void => {
    const next = RangeKeyboard.next(event.key, this.value, this.bounds, RangeElement.#rtl(this));

    if (next === undefined || this.disabled) return;

    event.preventDefault();

    if (this.#choose(next)) this.#change();
  };

  #onPointerdown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.disabled) return;

    event.preventDefault();
    this.focus();
    this.#drag = { pointerId: event.pointerId, from: this.value };
    // Keeps the moves coming when the pointer leaves the element; released by the browser on pointerup
    this.setPointerCapture(event.pointerId);
    this.#choose(this.#valueAt(event));
  };

  #onPointermove = (event: PointerEvent): void => {
    if (this.#drag?.pointerId === event.pointerId) this.#choose(this.#valueAt(event));
  };

  #onPointerup = (event: PointerEvent): void => {
    const drag = this.#drag;

    if (drag?.pointerId !== event.pointerId) return;

    this.#drag = undefined;

    if (this.value !== drag.from) this.#change();
  };

  /** The value under the pointer, along the track */
  #valueAt({ clientX }: PointerEvent): number {
    const { left, width } = this.getBoundingClientRect();
    const along = width === 0 ? 0 : Math.min(Math.max((clientX - left) / width, 0), 1);

    return RangeValue.at(RangeElement.#rtl(this) ? 1 - along : along, this.bounds);
  }

  static #rtl(element: Element): boolean {
    return getComputedStyle(element).direction === "rtl";
  }

  /** Makes the host reachable by Tab, keeping a `tabindex` the page gave it, or takes it out while disabled */
  static #focusable(host: HTMLElement, focusable: boolean): void {
    if (!focusable) host.removeAttribute("tabindex");
    else if (!host.hasAttribute("tabindex")) host.setAttribute("tabindex", "0");
  }
}

if (!customElements.get("tp-range")) customElements.define("tp-range", RangeElement);
