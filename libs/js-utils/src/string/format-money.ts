/**
 * Options of {@link formatMoney}
 */
export interface FormatMoneyOptions {
  /** Locale(s) to format in *(default: the runtime's locale)* */
  locale?: Intl.LocalesArgument;
  /**
   * How many decimals the currency's minor unit has, e.g. when a payment provider counts a currency differently
   * from `Intl` *(default: {@link currencyDigits} of the currency)*
   */
  digits?: number;
  /** How the currency is shown: `'symbol'` (`€`), `'narrowSymbol'` (`$` for `CAD`), `'code'` (`EUR`) or `'name'` *(default `'symbol'`)* */
  currencyDisplay?: Intl.NumberFormatOptions['currencyDisplay'];
}

/**
 * #### Currency Digits
 *
 * How many decimals a currency's minor unit has, as `Intl` knows it (ISO 4217 through CLDR):
 * `2` for `EUR` and `USD` (cents), `0` for `JPY` and `KRW`, `3` for `KWD` and `BHD`
 *
 * * * *
 * Example:
 * ```typescript
 * import { currencyDigits } from "@telperion/js-utils/string";
 *
 * currencyDigits('EUR'); // 2
 * currencyDigits('JPY'); // 0
 * ```
 * * * *
 * @param currency An ISO 4217 currency code, e.g. `'EUR'`
 * @return The number of decimals
 * @throws RangeError when `currency` is not a well-formed currency code
 */
export function currencyDigits(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/**
 * #### Format Money
 *
 * Formats an amount in a currency's minor unit (cents for `EUR`), as payment providers and databases keep money,
 * for people in the reader's locale: `1900` `EUR` is `€19.00`. The currency's own number of decimals divides the
 * amount ({@link currencyDigits}), so `500` `JPY` is `¥500`, not `¥5.00`, and `1500` `KWD` is `KWD 1.500`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { formatMoney } from "@telperion/js-utils/string";
 *
 * formatMoney(1900, 'EUR');                       // '€19.00'
 * formatMoney(500, 'JPY');                        // '¥500'
 * formatMoney(1900, 'EUR', { locale: 'de-DE' });  // '19,00 €'
 * formatMoney(-250, 'USD');                       // '-$2.50'
 * formatMoney(1900, 'EUR', { currencyDisplay: 'code' }); // 'EUR 19.00'
 * ```
 * * * *
 * @param amount The amount in the currency's minor unit, a whole number
 * @param currency An ISO 4217 currency code, e.g. `'EUR'`
 * @param options Locale, decimals and how the currency is shown, see {@link FormatMoneyOptions}
 * @return The formatted amount, e.g. `'€19.00'`
 * @throws RangeError when `amount` is `NaN` or infinite, or `currency` is not a well-formed currency code
 */
export function formatMoney(amount: number, currency: string, { locale, digits = currencyDigits(currency), currencyDisplay = 'symbol' }: FormatMoneyOptions = {}): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`formatMoney expects a finite amount, got ${amount}`);
  }

  return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount / 10 ** digits);
}
