/**
 * Options of {@link toLocalDateTimeInput} and {@link fromLocalDateTimeInput}
 */
export interface LocalDateTimeInputOptions {
  /**
   * The IANA time zone of the wall-clock time, e.g. `'Europe/Istanbul'`
   *
   * @default the runtime's time zone (the browser's, in a page)
   */
  timeZone?: string;
}

/**
 * An instant as the value of an `<input type="datetime-local">`: `'YYYY-MM-DDTHH:mm'`, the wall-clock time in the
 * runtime's time zone (or `timeZone`). Seconds are left out, as the input shows them only with a `step` below 60.
 *
 * Takes a `Date`, an ISO timestamp (as servers send it) or epoch milliseconds; nothing (`null`, `undefined`, `''`)
 * and invalid dates give `''`, the value of an empty input.
 *
 * #### Example
 * ```typescript
 * import { toLocalDateTimeInput } from "@telperion/js-utils/time";
 *
 * toLocalDateTimeInput('2026-12-10T09:45:00.000Z', { timeZone: 'Europe/Istanbul' }); // '2026-12-10T12:45'
 * toLocalDateTimeInput(meeting.startsAt); // in the browser's time zone
 * toLocalDateTimeInput(null); // ''
 * ```
 *
 * @param value The instant to show
 * @param options The time zone, if not the runtime's
 * @returns The `datetime-local` value, or `''`
 */
export function toLocalDateTimeInput(
  value: Date | string | number | null | undefined,
  { timeZone }: LocalDateTimeInputOptions = {},
): string {
  const date = new Date(value ?? Number.NaN);

  return Number.isNaN(date.getTime()) ? '' : wallClock(date, timeZone).slice(0, 16);
}

/**
 * The instant of an `<input type="datetime-local">` value: its wall-clock time read in the runtime's time zone
 * (or `timeZone`), as a `Date` (call `toISOString()` on it for a server).
 *
 * Accepts `'YYYY-MM-DDTHH:mm'`, with optional seconds and milliseconds (`:ss`, `:ss.sss`), as the input gives it.
 * An empty or malformed value gives `null`.
 *
 * Times that a daylight saving change skips or repeats read as the `Date` constructor reads them: a skipped time
 * moves forward by the gap (02:30 on the night clocks go from 02:00 to 03:00 is 03:30), and a repeated time is its
 * first occurrence.
 *
 * #### Example
 * ```typescript
 * import { fromLocalDateTimeInput } from "@telperion/js-utils/time";
 *
 * fromLocalDateTimeInput('2026-12-10T12:45', { timeZone: 'Europe/Istanbul' }); // 2026-12-10T09:45:00.000Z
 * fromLocalDateTimeInput(form.value.startsAt)?.toISOString() ?? null; // in the browser's time zone
 * fromLocalDateTimeInput(''); // null
 * ```
 *
 * @param value The input's value
 * @param options The time zone, if not the runtime's
 * @returns The instant, or `null`
 */
export function fromLocalDateTimeInput(
  value: string | null | undefined,
  { timeZone }: LocalDateTimeInputOptions = {},
): Date | null {
  // As UTC, the wall-clock time is a number to shift by the zone's offset; `Date.parse` rejects impossible dates
  const wall = LOCAL_DATE_TIME.test(value ?? '') ? Date.parse(`${value}Z`) : Number.NaN;
  // The offsets a day before and after: equal unless the zone changes its offset in between
  const candidates = [wall - DAY, wall + DAY].map(around => wall - offset(around, timeZone));
  // A candidate is right when the zone has its offset at that instant: both in a repeated hour, none in a skipped one
  const valid = candidates.filter(instant => offset(instant, timeZone) === wall - instant);

  return Number.isNaN(wall) ? null : new Date(valid.length > 0 ? Math.min(...valid) : candidates[0]);
}

/** A `datetime-local` value: date, hours and minutes, optional seconds and milliseconds */
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;

const DAY = 24 * 60 * 60 * 1000;

/** The wall-clock time of an instant in a time zone, as `'YYYY-MM-DDTHH:mm:ss'` */
function wallClock(date: Date, timeZone: string | undefined): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date).map(({ type, value }) => [type, value]),
  );

  return `${parts['year'].padStart(4, '0')}-${parts['month']}-${parts['day']}T${parts['hour']}:${parts['minute']}:${parts['second']}`;
}

/** How far a time zone's wall clock is ahead of UTC at an instant, in milliseconds (whole seconds) */
function offset(instant: number, timeZone: string | undefined): number {
  const second = Math.floor(instant / 1000) * 1000;

  return Number.isNaN(instant) ? 0 : Date.parse(`${wallClock(new Date(second), timeZone)}Z`) - second;
}
