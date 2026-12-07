import { addMonths } from "@telperion/js-utils/time/add-months";

/**
 * Moves a date by whole calendar years in UTC, keeping the time of day; it does not add 365-day blocks. 29 February
 * clamps to 28 February in a common year (not 1 March, as `Date#setUTCFullYear` gives). Returns a new `Date` and leaves
 * the input unchanged.
 *
 * Unlike `years()`, which is a fixed 365-day duration, this follows the calendar.
 *
 * #### Example
 * ```typescript
 * import { addYears } from "@telperion/js-utils/time";
 *
 * addYears(new Date('2025-06-15T12:00:00Z'), 3); // 2028-06-15T12:00:00Z
 * addYears(new Date('2024-02-29T12:00:00Z'), 1); // 2025-02-28T12:00:00Z
 * ```
 *
 * @param date - The date to move
 * @param years - Whole years to add; negative values move backwards, fractions are truncated
 * @returns A new `Date`, `years` calendar years from `date` (UTC)
 */
export function addYears(date: Date, years: number): Date {
  return addMonths(date, Math.trunc(years) * 12);
}
