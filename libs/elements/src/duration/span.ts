import type { DurationRounding } from "@telperion/js-utils/time/format-duration";

import { parseDate } from "../utils/time/parse";
import type { DateInput } from "../utils/time/types";

const SECOND = 1000;

/** What a `<tp-duration>` is given. */
export interface SpanInput {
  value?: number | null;
  since?: DateInput | null;
  until?: DateInput | null;
  /** Order of numeric dates (`22/01/2024`). */
  locale?: string;
}

/** The length of time to show at one moment. */
export interface Span {
  /** Length in ms, never negative. Whole seconds while `live`. */
  length: number;
  /** Time that passed rounds down, time that is left rounds up, a fixed length to the nearest. */
  rounding: DurationRounding;
  /** Whether the length changes with the clock. */
  live: boolean;
  /** Epoch ms at which a countdown reaches zero; only countdowns have one. */
  endsAt?: number;
}

/** Epoch ms of a date input: `undefined` when there is none, `NaN` when it cannot be read. */
function instant(input: DateInput | null | undefined, locale: string | undefined, now: number): number | undefined {
  const empty = input === null || input === undefined || (typeof input === "string" && !input.trim());

  return empty ? undefined : (parseDate(input, { locale, now })?.getTime() ?? NaN);
}

/** The time from `start` to `end`; a missing one is the current time, which makes the length live. */
function between(start: number | undefined, end: number | undefined, now: number): Span | undefined {
  if (start !== undefined && end !== undefined) return { length: end - start, rounding: "nearest", live: false };

  if (start !== undefined) return { length: Math.floor((now - start) / SECOND) * SECOND, rounding: "down", live: true };

  if (end !== undefined) {
    return { length: Math.ceil((end - now) / SECOND) * SECOND, rounding: "up", live: true, endsAt: end };
  }

  return undefined;
}

/**
 * Derives the length of time to show at `now`: `value`, or the time between
 * `since` and `until`. `undefined` when there is nothing (valid) to show.
 */
export function resolveSpan({ value, since, until, locale }: SpanInput, now: number): Span | undefined {
  const span: Span | undefined =
    typeof value === "number"
      ? { length: value, rounding: "nearest", live: false }
      : between(instant(since, locale, now), instant(until, locale, now), now);

  return span && Number.isFinite(span.length) ? { ...span, length: Math.max(0, span.length) } : undefined;
}
