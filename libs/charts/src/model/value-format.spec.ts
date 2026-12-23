import { ValueFormat } from './value-format';

describe('ValueFormat', () => {
  it('reads money in the minor unit and formats it in full and compact', () => {
    const format = new ValueFormat({ currency: 'EUR', locale: 'en' });

    expect(format.major(1010000)).toBeCloseTo(10100);
    expect(format.full(10100)).toBe('€10,100.00');
    expect(format.compact(10000)).toBe('€10K');
  });

  it('knows currencies without decimals', () => {
    expect(new ValueFormat({ currency: 'JPY' }).major(500)).toBe(500);
  });

  it('formats plain numbers and units', () => {
    expect(new ValueFormat({ locale: 'en' }).full(1234.5)).toBe('1,234.5');
    expect(new ValueFormat({ unit: 'kilobyte', locale: 'en' }).full(2)).toBe('2 kB');
  });
});
