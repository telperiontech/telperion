import { formatDuration, type DurationFormat, type FormatDurationOptions } from "@telperion/js-utils/time/format-duration";
import { html, LitElement, nothing } from "lit";
import { property } from "lit/decorators.js";

import { resolveLocale } from "../utils/time/locale";
import { subscribe } from "../utils/time/ticker";
import type { DateInput } from "../utils/time/types";
import { onDeadline } from "./deadline";
import { isoDuration } from "./iso-duration";
import { resolveSpan, type Span } from "./span";
import { durationStyles } from "./styles";

/** How often a live duration updates, in ms. */
const TICK = 1000;
const FORMATS: DurationFormat[] = ["short", "long", "clock"];
const UNITS = [1, 2, 3, 4] as const;

declare global {
  interface HTMLElementTagNameMap {
    /**
     * An amount of time: a fixed one (`value` in ms, or from `since` to
     * `until`), the time that has passed `since` a moment, or a countdown
     * `until` one.
     *
     * @example
     * ```html
     * <tp-duration value="200000"></tp-duration>
     * <tp-duration since="2024-01-22T14:30:00Z"></tp-duration>
     * <tp-duration until="2024-01-22T14:30:00Z" format="clock"></tp-duration>
     * ```
     */
    "tp-duration": DurationElement;
  }

  interface HTMLElementEventMap {
    "tp-duration-end": CustomEvent<void>;
  }
}

/**
 * `<tp-duration>` &mdash; an amount of time (`3m 20s`), fixed or live.
 *
 * - **Fixed**: `value` in milliseconds, or the time from `since` to `until`.
 * - **Counting up**: `since` alone shows the time that has passed, in full
 *   seconds.
 * - **Countdown**: `until` alone shows the time that is left. It stops at zero
 *   and fires `tp-duration-end` once, at the moment it ends.
 * - **Format**: `short` (`3m 20s`), `long` (`3 minutes, 20 seconds`, localized)
 *   or `clock` (`3:20`), by `formatDuration` of `@telperion/js-utils`.
 * - Never negative: a moment on the wrong side of the other one shows zero.
 * - Live durations tick on the clock shared with `<tp-date>`, paused while the
 *   tab is hidden. To screen readers they are a `timer`: read when reached,
 *   not announced on every change.
 * - Without a valid input the element shows its own content, a placeholder
 *   that is also the no-JS / pre-upgrade fallback.
 *
 * @element tp-duration
 *
 * @attr {number} value - The duration in milliseconds. Wins over `since` and `until`.
 * @attr {string} since - Start of the duration: ISO 8601, epoch ms or a numeric date in the locale's order. Alone, the duration counts up.
 * @attr {string} until - End of the duration, read like `since`. Alone, the duration counts down.
 * @attr {"short" | "long" | "clock"} [format="short"] - `3m 20s`, `3 minutes, 20 seconds` or `3:20`.
 * @attr {1 | 2 | 3 | 4} [units=2] - How many units to show at most, from the largest one that is not zero. Not used by `clock`.
 * @attr {string} [locale=""] - BCP 47 locale. Defaults to the nearest `lang` attribute, then the browser.
 *
 * @fires tp-duration-end - When a countdown reaches zero, once per `until`. Also when it had already ended at first render.
 *
 * @slot - Shown while there is no valid duration, e.g. a dash.
 *
 * @csspart time - The rendered `<time>` element.
 *
 * @cssprop --tp-duration-numeric - `font-variant-numeric` of the output. Defaults to `tabular-nums`.
 */
export class DurationElement extends LitElement {
  static override styles = durationStyles;

  /** The duration in milliseconds. Wins over `since` and `until`. */
  @property({ converter: value => (value?.trim() ? Number(value) : undefined) })
  value?: number | null;

  /** Start of the duration, as a `Date`, epoch ms or string. Without `until` the duration counts up. */
  @property()
  since?: DateInput | null;

  /** End of the duration, as a `Date`, epoch ms or string. Without `since` the duration counts down. */
  @property()
  until?: DateInput | null;

  /** `short` (default, `3m 20s`), `long` (`3 minutes, 20 seconds`) or `clock` (`3:20`). */
  @property()
  format: DurationFormat = "short";

  /** How many units to show at most, from the largest one that is not zero. Not used by `clock`. */
  @property({ type: Number })
  units: 1 | 2 | 3 | 4 = 2;

  /** BCP 47 locale. Defaults to the nearest `lang` attribute, then the browser. */
  @property()
  locale = "";

  #span?: Span;
  #stopTicking?: () => void;
  #cancelDeadline?: () => void;
  #deadline?: number;
  /** The `until` whose end has been announced with `tp-duration-end`. */
  #ended?: number;

  override connectedCallback(): void {
    super.connectedCallback();
    // Re-subscribe to the ticker after a reconnect.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#tick(false);
    this.#waitFor(undefined);
  }

  protected override willUpdate(): void {
    this.#span = resolveSpan(
      { value: this.value, since: this.since, until: this.until, locale: resolveLocale(this, this.locale) },
      Date.now(),
    );
  }

  protected override render(): unknown {
    const span = this.#span;

    if (!span) return html`<slot></slot>`;

    const { length, rounding, live } = span;
    const options: FormatDurationOptions = {
      format: FORMATS.find(format => format === this.format),
      units: UNITS.find(units => units === this.units),
      rounding,
      locale: resolveLocale(this, this.locale),
    };
    const words = formatDuration(length, { ...options, format: "long", units: live ? options.units : 4 });

    // A `timer` is a live region that is off: its changes are not announced, not even inside another live region.
    return html`<time
      part="time"
      datetime=${isoDuration(length)}
      role=${live ? "timer" : nothing}
      aria-live=${live ? "off" : nothing}
      aria-label=${live ? words : nothing}
      title=${live ? nothing : words}
      >${formatDuration(length, options)}</time
    >`;
  }

  protected override updated(): void {
    const span = this.#span;
    const over = span?.endsAt !== undefined && span.length === 0;

    this.#tick(this.isConnected && !!span?.live && !over);
    this.#waitFor(this.isConnected && !over ? span?.endsAt : undefined);

    if (over && this.#ended !== span.endsAt) {
      this.#ended = span.endsAt;
      this.dispatchEvent(new CustomEvent<void>("tp-duration-end", { bubbles: true, composed: true }));
    }
  }

  #tick(on: boolean): void {
    if (on === !!this.#stopTicking) return;

    this.#stopTicking?.();
    this.#stopTicking = on ? subscribe(TICK, () => this.requestUpdate()) : undefined;
  }

  /** Renders zero exactly when the countdown ends, between two ticks and in hidden tabs too. */
  #waitFor(deadline: number | undefined): void {
    if (deadline === this.#deadline) return;

    this.#cancelDeadline?.();
    this.#deadline = deadline;
    this.#cancelDeadline = deadline === undefined ? undefined : onDeadline(deadline, () => this.requestUpdate());
  }
}

if (!customElements.get("tp-duration")) customElements.define("tp-duration", DurationElement);
