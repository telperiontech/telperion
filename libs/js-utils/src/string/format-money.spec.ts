import { currencyDigits, formatMoney } from './format-money';

/** Intl separates the currency and the number with a no-break space in some locales */
const plain = (text: string) => text.replace(/[  ]/g, ' ');

describe('formatMoney', () => {
  it.each([
    [1900, 'EUR', '€19.00'],
    [5, 'USD', '$0.05'],
    [500, 'JPY', '¥500'],
    [1500, 'KWD', 'KWD 1.500'],
    [-250, 'USD', '-$2.50'],
    [0, 'EUR', '€0.00'],
  ])('formats %i %s as %s', (amount, currency, expected) => {
    expect(plain(formatMoney(amount, currency, { locale: 'en-US' }))).toBe(expected);
  });

  it('formats in the given locale', () => {
    expect(plain(formatMoney(1900, 'EUR', { locale: 'de-DE' }))).toBe('19,00 €');
    expect(plain(formatMoney(123456, 'TRY', { locale: 'tr-TR' }))).toBe('₺1.234,56');
  });

  it('takes the decimals and the currency display from the options', () => {
    expect(plain(formatMoney(1900, 'HUF', { locale: 'en-US', digits: 0, currencyDisplay: 'code' }))).toBe('HUF 1,900');
    expect(plain(formatMoney(1900, 'EUR', { locale: 'en-US', currencyDisplay: 'code' }))).toBe('EUR 19.00');
  });

  it('throws a RangeError for an amount that is not finite or a malformed currency', () => {
    expect(() => formatMoney(Number.NaN, 'EUR')).toThrow(RangeError);
    expect(() => formatMoney(Number.POSITIVE_INFINITY, 'EUR')).toThrow(RangeError);
    expect(() => formatMoney(100, 'EURO')).toThrow(RangeError);
  });
});

describe('currencyDigits', () => {
  it.each([
    ['EUR', 2],
    ['JPY', 0],
    ['KRW', 0],
    ['KWD', 3],
  ])('gives %s %i decimals', (currency, digits) => {
    expect(currencyDigits(currency)).toBe(digits);
  });
});
