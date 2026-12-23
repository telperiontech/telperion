import { currencyDigits } from '@telperion/js-utils/string/format-money';

/** What a chart's values are: money in a currency's minor unit, an amount in an `Intl` unit, or plain numbers */
export interface ValueFormatOptions {
  /** ISO 4217: values are integers in its minor unit (cents for `EUR`) */
  readonly currency?: string | null;
  /** An `Intl` unit (`percent`, `kilobyte`, …) */
  readonly unit?: string | null;
  /** BCP 47; `undefined` is the browser's */
  readonly locale?: string | null;
}

/**
 * How a chart's values are read and written: divided once at the edge into major units, so the scale, the ticks
 * and the formatters see one shape, then formatted in full (tooltip, focus labels) or compact (the axis).
 */
export class ValueFormat {
  /** What one input value is in major units: `0.01` for cents, `1` otherwise */
  readonly scale: number;
  readonly #full: Intl.NumberFormat;
  readonly #compact: Intl.NumberFormat;

  constructor({ currency, unit, locale }: ValueFormatOptions = {}) {
    const style: Intl.NumberFormatOptions = {
      ...(unit ? { style: 'unit', unit } : {}),
      ...(currency ? { style: 'currency', currency } : {}),
    };
    const locales = locale || undefined;

    this.scale = 10 ** -(currency ? currencyDigits(currency) : 0);
    this.#full = new Intl.NumberFormat(locales, style);
    this.#compact = new Intl.NumberFormat(locales, { ...style, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }

  /** An input value (minor units for money) in major units */
  major(value: number): number {
    return value * this.scale;
  }

  /** A major-unit value in full: `€10,100.00` */
  full(value: number): string {
    return this.#full.format(value);
  }

  /** A major-unit value for the axis: `€10K` */
  compact(value: number): string {
    return this.#compact.format(value);
  }
}
