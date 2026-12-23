/** A date given to an element: a `Date`, epoch milliseconds, or a string parsed like `<tp-date>`'s text content. */
export type DateInput = Date | number | string;

/**
 * Wall-clock fields of an instant in a given time zone.
 * `month` is 1-12, `weekday` is 0 (Sunday) - 6.
 */
export interface DateFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
  weekday: number;
}
