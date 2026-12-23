import { computed, Signal } from "@lit-labs/signals";
import { formatDuration, type DurationFormat, type FormatDurationOptions } from "@telperion/js-utils/time/format-duration";
import { ObserveController } from "@telperion/lit-kit/observe-controller";
import { SignalLitElement } from "@telperion/lit-kit/signal-lit-element";
import { signalProperty } from "@telperion/lit-kit/signal-property";
import { html, nothing } from "lit";
import { property } from "lit/decorators.js";
import { BehaviorSubject, distinctUntilChanged, filter, startWith, switchMap } from "rxjs";

import { resolveLocale } from "../utils/time/locale";
import type { DateInput } from "../utils/time/types";
import { clock } from "./clock";
import { isoDuration } from "./iso-duration";
import { resolveSpan } from "./span";
import { durationStyles } from "./styles";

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
export class DurationElement extends SignalLitElement {
  static override styles = durationStyles;

  /**
   * The duration in milliseconds. Wins over `since` and `until`.
   *
   * @attr value
   */
  @signalProperty<number | null | undefined>({ converter: value => (value?.trim() ? Number(value) : undefined) })
  value?: number | null;

  /**
   * Start of the duration, as a `Date`, epoch ms or string. Without `until` the duration counts up.
   *
   * @attr since
   */
  @signalProperty()
  since?: DateInput | null;

  /**
   * End of the duration, as a `Date`, epoch ms or string. Without `since` the duration counts down.
   *
   * @attr until
   */
  @signalProperty()
  until?: DateInput | null;

  /** `short` (default, `3m 20s`), `long` (`3 minutes, 20 seconds`) or `clock` (`3:20`). */
  @property()
  format: DurationFormat = "short";

  /** How many units to show at most, from the largest one that is not zero. Not used by `clock`. */
  @property({ type: Number })
  units: 1 | 2 | 3 | 4 = 2;

  /**
   * BCP 47 locale. Defaults to the nearest `lang` attribute, then the browser.
   *
   * @attr locale
   */
  @signalProperty()
  locale = "";

  /** What to show, derived anew from the current time on every tick and whenever an input changes. */
  readonly #span = computed(() => {
    this.#ticked.get();

    return resolveSpan(
      { value: this.value, since: this.since, until: this.until, locale: resolveLocale(this, this.locale) },
      Date.now(),
    );
  });
  /** The `until` of a countdown that is over. */
  readonly #ended = computed(() => {
    const span = this.#span.get();

    return span?.length === 0 ? span.endsAt : undefined;
  });
  /** Until when the duration changes by itself, see {@link clock}. */
  readonly #liveUntil = computed(() => {
    const span = this.#span.get();

    return span?.live && this.#ended.get() === undefined ? (span.endsAt ?? Infinity) : undefined;
  });

  readonly #liveUntil$ = new BehaviorSubject<number | undefined>(undefined);
  readonly #ended$ = new BehaviorSubject<number | undefined>(undefined);
  /** When the duration was last due for an update, while connected. */
  readonly #ticked = new ObserveController(
    this,
    () => this.#liveUntil$.pipe(distinctUntilChanged(), switchMap(clock), startWith(Date.now())),
    0,
  );

  constructor() {
    super();
    // Outlives a disconnect, so a countdown that has ended does not end again when the element is moved.
    this.#ended$
      .pipe(
        distinctUntilChanged(),
        filter(until => until !== undefined),
      )
      .subscribe(() => this.dispatchEvent(new CustomEvent<void>("tp-duration-end", { bubbles: true, composed: true })));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.updateEffect(() => this.#liveUntil$.next(this.#liveUntil.get()));
    this.updateEffect(() => {
      const ended = this.#ended.get();

      // Listeners of `tp-duration-end` run in here; what they read is not the effect's.
      Signal.subtle.untrack(() => this.#ended$.next(ended));
    });
  }

  protected override render(): unknown {
    const span = this.#span.get();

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
}

if (!customElements.get("tp-duration")) customElements.define("tp-duration", DurationElement);
