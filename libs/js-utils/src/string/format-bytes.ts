/** Units {@link formatBytes} picks from, one per power of 1000 */
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte', 'petabyte'] as const;

/**
 * Options of {@link formatBytes}
 */
export interface FormatBytesOptions {
  /** Locale(s) to format in *(default: the runtime's locale)* */
  locale?: Intl.LocalesArgument;
  /** Most digits after the decimal separator *(default `1`)* */
  maximumFractionDigits?: number;
}

/**
 * #### Format Bytes
 *
 * Formats a byte count with decimal (SI, 1000-based) units in the reader's locale:
 * `B`, `kB`, `MB`, `GB`, `TB` and `PB`, with `Intl.NumberFormat`'s `unit` style.
 *
 * - Below 1000 the unit is `B` (Intl's short unit for a byte is the word "byte", which reads wrong next to `kB`).
 * - The unit is chosen after rounding, so `999 950` is `1 MB`, not `1,000 kB`.
 * - Beyond petabytes the number grows: `2,000 PB`.
 * - Negative counts keep their sign (`-1.5 kB`), e.g. for a change in size.
 * - Binary units (KiB, MiB) are not offered: Intl has no units for them.
 *
 * * * *
 * Example:
 * ```typescript
 * import { formatBytes } from "@telperion/js-utils/string";
 *
 * formatBytes(512);           // '512 B'
 * formatBytes(1500);          // '1.5 kB'
 * formatBytes(3_420_000);     // '3.4 MB'
 * formatBytes(3_420_000, { maximumFractionDigits: 2 }); // '3.42 MB'
 * formatBytes(1500, { locale: 'de-DE' });               // '1,5 kB'
 * ```
 * * * *
 * @param value Number of bytes
 * @param options Locale and precision, see {@link FormatBytesOptions}
 * @return The formatted size, e.g. `'1.5 kB'`
 * @throws RangeError when `value` is `NaN` or infinite
 */
export function formatBytes(value: number, { locale, maximumFractionDigits = 1 }: FormatBytesOptions = {}): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatBytes expects a finite number of bytes, got ${value}`);
  }

  const precision = 10 ** maximumFractionDigits;
  const exponent = UNITS.findIndex((_, power) =>
    power === UNITS.length - 1 || Math.round((Math.abs(value) / 1000 ** power) * precision) / precision < 1000
  );

  return new Intl.NumberFormat(locale, { style: 'unit', unit: UNITS[exponent], unitDisplay: 'short', maximumFractionDigits })
    .formatToParts(value / 1000 ** exponent)
    .map(part => (exponent === 0 && part.type === 'unit' ? 'B' : part.value))
    .join('');
}
