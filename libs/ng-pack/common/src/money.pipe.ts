import { Pipe, type PipeTransform } from '@angular/core';
import { formatMoney, type FormatMoneyOptions } from '@telperion/js-utils/string/format-money';

/**
 * Angular pipe that formats an amount in a currency's minor unit (`1900`, `'EUR'`) for people (`€19.00`), with
 * `formatMoney` of `@telperion/js-utils/string`: the currency's own number of decimals, so `500` `JPY` is `¥500`.
 *
 * It formats in the runtime's locale (the browser's), not Angular's `LOCALE_ID`; pass `{ locale }` for another.
 * `null` and `undefined` give `''`.
 *
 * @example
 * ```html
 * <td>{{ plan.price | money: plan.currency }}</td>
 * <td>{{ invoice.total | money: invoice.currency : { currencyDisplay: 'code' } }}</td>
 * ```
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  /**
   * @param amount The amount in the currency's minor unit, e.g. cents
   * @param currency An ISO 4217 currency code, e.g. `'EUR'`
   * @param options Locale, decimals and how the currency is shown
   * @returns The formatted amount, e.g. `'€19.00'`
   */
  transform(amount: number | null | undefined, currency: string, options?: FormatMoneyOptions): string {
    return amount === null || amount === undefined ? '' : formatMoney(amount, currency, options);
  }
}
