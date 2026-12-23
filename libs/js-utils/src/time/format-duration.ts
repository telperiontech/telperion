import { days } from '@telperion/js-utils/time/days';
import { hours } from '@telperion/js-utils/time/hours';
import { minutes } from '@telperion/js-utils/time/minutes';
import { seconds } from '@telperion/js-utils/time/seconds';

/**
 * How {@link formatDuration} writes a duration: `'short'` (`3m 20s`), `'long'` (`3 minutes, 20 seconds`, localized)
 * or `'clock'` (`3:20`)
 */
export type DurationFormat = 'short' | 'long' | 'clock';

/**
 * How {@link formatDuration} rounds to the smallest unit it shows: to the `'nearest'` one, `'down'` (time that has
 * fully passed) or `'up'` (time left, so nothing reads as zero before it is over)
 */
export type DurationRounding = 'nearest' | 'down' | 'up';

/**
 * Options of {@link formatDuration}
 */
export interface FormatDurationOptions {
  /** How the duration is written, see {@link DurationFormat} *(default `'short'`)* */
  format?: DurationFormat;
  /**
   * How many units to show at most, counted from the largest one that is not zero *(default `2`)*.
   * `'clock'` always goes down to the seconds and ignores it.
   */
  units?: 1 | 2 | 3 | 4;
  /** How to round to the smallest unit shown *(default `'nearest'`)* */
  rounding?: DurationRounding;
  /** Locale(s) of the `'long'` format *(default: the runtime's locale)*; `'short'` and `'clock'` read the same everywhere */
  locale?: Intl.LocalesArgument;
}

/** An amount of one unit, e.g. 3 minutes */
interface DurationPart {
  unit: 'day' | 'hour' | 'minute' | 'second';
  symbol: string;
  size: number;
  amount: number;
}

/** The units shown, largest first. Weeks, months and years are left out, as days are easier to compare: `25d`, not `3w 4d`. */
const UNITS = [
  { unit: 'day', symbol: 'd', size: days(1) },
  { unit: 'hour', symbol: 'h', size: hours(1) },
  { unit: 'minute', symbol: 'm', size: minutes(1) },
  { unit: 'second', symbol: 's', size: seconds(1) },
] as const;
const ROUND: Record<DurationRounding, (value: number) => number> = {
  nearest: Math.round,
  down: Math.floor,
  up: Math.ceil,
};

/** The units of a length that are not zero, largest first; zero seconds when all are */
function toParts(length: number): DurationPart[] {
  const parts = UNITS.map((unit, index) => ({
    ...unit,
    amount: Math.floor((index ? length % UNITS[index - 1].size : length) / unit.size),
  }));
  const filled = parts.filter(({ amount }) => amount > 0);

  return filled.length ? filled : parts.slice(-1);
}

/** The size of the smallest of `units` units, counted from the largest one that fits into `length` */
function precisionOf(length: number, units: number): number {
  const largest = UNITS.findIndex(({ size }) => length >= size);

  return (largest < 0 ? undefined : UNITS[largest + units - 1])?.size ?? seconds(1);
}

/** Writes a length already rounded, `sign` being `-1` for a negative duration */
type DurationWriter = (length: number, sign: 1 | -1, locale?: Intl.LocalesArgument) => string;

const signText = (sign: 1 | -1) => (sign < 0 ? '-' : '');
const WRITERS: Record<DurationFormat, DurationWriter> = {
  short: (length, sign) =>
    signText(sign) +
    toParts(length)
      .map(({ amount, symbol }) => `${amount}${symbol}`)
      .join(' '),

  // What Intl.DurationFormat does (the sign goes on the first unit only), which Node.js has only from version 23
  long: (length, sign, locale) =>
    new Intl.ListFormat(locale, { type: 'unit', style: 'long' }).format(
      toParts(length).map(({ amount, unit }, index) =>
        new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(index ? amount : sign * amount),
      ),
    ),

  clock: (length, sign) => {
    const hour = Math.floor(length / hours(1));
    const minute = Math.floor((length % hours(1)) / minutes(1));
    const second = (length % minutes(1)) / seconds(1);
    const [first, ...rest] = [...(hour ? [hour] : []), minute, second];

    return signText(sign) + [first, ...rest.map(amount => String(amount).padStart(2, '0'))].join(':');
  },
};

/**
 * #### Format Duration
 *
 * Formats an amount of time in milliseconds for people, the counterpart of `parseDuration`: `3m 20s`, `25d 15h`.
 *
 * - **Units**: days, hours, minutes and seconds, the largest first. At most `units` of them (two by default), counted
 *   from the largest one that is not zero; the ones that are zero are left out, so one hour and 5 seconds is `1h`.
 * - **Formats**: `'short'` (`3m 20s`, the same in every locale), `'long'` (`3 minutes, 20 seconds`, in the `locale`'s
 *   words and digits) and `'clock'` (`3:20`, `1:02:05`), whose hours go on past 24.
 * - **Rounding**: to the nearest value of the smallest unit shown, before the units are picked, so it carries over:
 *   59.6 seconds is `1m`, never `60s`, and 23 hours 59 minutes 40 seconds is `1d`. `rounding: 'down'` suits time that
 *   passed so far, `'up'` time that is left.
 * - Less than a second is rounded to `0s` or `1s`; zero is `0s`.
 * - A negative duration is its length with a minus sign in front (`-3m 20s`), also rounded by length.
 *
 * * * *
 * Example:
 * ```typescript
 * import { formatDuration } from "@telperion/js-utils/time";
 *
 * formatDuration(200_000);                                   // '3m 20s'
 * formatDuration(3_845_000);                                 // '1h 4m'
 * formatDuration(3_845_000, { units: 3 });                   // '1h 4m 5s'
 * formatDuration(200_000, { format: 'long', locale: 'tr' }); // '3 dakika 20 saniye'
 * formatDuration(3_725_000, { format: 'clock' });            // '1:02:05'
 * formatDuration(59_600);                                    // '1m'
 * formatDuration(59_600, { rounding: 'down' });              // '59s'
 * ```
 * * * *
 * @param value Number of milliseconds
 * @param options Format, number of units, rounding and locale, see {@link FormatDurationOptions}
 * @return The formatted duration, e.g. `'3m 20s'`
 * @throws RangeError when `value` is `NaN` or infinite
 */
export function formatDuration(
  value: number,
  { format = 'short', units = 2, rounding = 'nearest', locale }: FormatDurationOptions = {},
): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatDuration expects a finite number of milliseconds, got ${value}`);
  }

  const length = Math.abs(value);
  const precision = format === 'clock' ? seconds(1) : precisionOf(length, units);
  const rounded = ROUND[rounding](length / precision) * precision;

  return WRITERS[format](rounded, rounded > 0 && value < 0 ? -1 : 1, locale);
}
