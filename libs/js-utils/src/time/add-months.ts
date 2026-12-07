/**
 * Moves a date by whole calendar months in UTC, keeping the time of day. When the target month is shorter, the day
 * clamps to its last day (31 January + 1 month → 28 or 29 February), instead of rolling over into the next month as
 * `Date#setUTCMonth` does. Returns a new `Date` and leaves the input unchanged.
 *
 * Unlike `months()`, which is a fixed 30-day duration, this follows the calendar.
 *
 * #### Example
 * ```typescript
 * import { addMonths } from "@telperion/js-utils/time";
 *
 * addMonths(new Date('2024-01-31T09:30:00Z'), 1); // 2024-02-29T09:30:00Z
 * addMonths(new Date('2024-03-31T09:30:00Z'), -1); // 2024-02-29T09:30:00Z
 * ```
 *
 * @param date - The date to move
 * @param months - Whole months to add; negative values move backwards, fractions are truncated
 * @returns A new `Date`, `months` calendar months from `date` (UTC)
 */
export function addMonths(date: Date, months: number): Date {
  // Step from the 1st, so the month change itself can never roll over, then clamp the day to the target month.
  const moved = new Date(date.getTime());
  moved.setUTCDate(1);
  moved.setUTCMonth(moved.getUTCMonth() + Math.trunc(months));
  moved.setUTCDate(Math.min(date.getUTCDate(), daysInUtcMonth(moved)));

  return moved;
}

/** Number of days in the UTC month of `date`. */
function daysInUtcMonth(date: Date): number {
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(date.getTime());
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);

  return lastDay.getUTCDate();
}
