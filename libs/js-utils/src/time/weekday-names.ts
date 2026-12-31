/**
 * A day of the week as ISO 8601 and `Intl.Locale` number it: `1` is Monday, `7` is Sunday
 */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Options of {@link weekdayNames}
 */
export interface WeekdayNamesOptions {
  /** `'long'` (`Monday`), `'short'` (`Mon`) or `'narrow'` (`M`, not unique) *(default `'long'`)* */
  width?: 'long' | 'short' | 'narrow';
  /** The day the list starts with, `1` for Monday to `7` for Sunday *(default `1`)* */
  firstDay?: IsoWeekday;
}

/**
 * The names of the seven days of the week in a language, from Monday on (or from `firstDay`), e.g. for the head of a
 * calendar or a list of opening hours. The names are the same in every time zone.
 *
 * #### Example
 * ```typescript
 * import { weekdayNames } from "@telperion/js-utils/time";
 *
 * weekdayNames('en'); // ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
 * weekdayNames('tr', { width: 'short' }); // ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
 * weekdayNames('en', { width: 'short', firstDay: 7 }); // ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
 * ```
 *
 * @param locale Locale(s) of the names *(default: the runtime's locale)*
 * @param options The width of the names and the first day of the list
 * @returns Seven names, in the order of the week
 */
export function weekdayNames(locale?: Intl.LocalesArgument, { width = 'long', firstDay = 1 }: WeekdayNamesOptions = {}): string[] {
  // Read in UTC as they are made: in the runtime's zone a day could get its neighbour's name
  const { format } = new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' });

  // 1 January 2024 was a Monday, so the day of that month is the number of the weekday
  return Array.from({ length: 7 }, (_, index) => format(Date.UTC(2024, 0, firstDay + index)));
}
