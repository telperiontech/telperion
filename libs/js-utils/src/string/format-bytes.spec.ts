import { formatBytes } from './format-bytes';

describe('Format Bytes Function', () => {
  const locale = 'en-US';

  it.each([
    [0, '0 B'],
    [1, '1 B'],
    [512, '512 B'],
    [999, '999 B'],
    [1000, '1 kB'],
    [1500, '1.5 kB'],
    [3_420_000, '3.4 MB'],
    [7_250_000_000, '7.3 GB'],
    [2e12, '2 TB'],
    [1.5e15, '1.5 PB'],
    [2e18, '2,000 PB'],
  ])('should format %p as %p', (value, expected) => {
    expect(formatBytes(value, { locale })).toBe(expected);
  });

  it('should pick the unit after rounding', () => {
    expect(formatBytes(999.96, { locale })).toBe('1 kB');
    expect(formatBytes(999_950, { locale })).toBe('1 MB');
    expect(formatBytes(999_940, { locale })).toBe('999.9 kB');
    expect(formatBytes(999_950, { locale, maximumFractionDigits: 2 })).toBe('999.95 kB');
  });

  it('should use the given maximum fraction digits', () => {
    expect(formatBytes(3_456_789, { locale, maximumFractionDigits: 0 })).toBe('3 MB');
    expect(formatBytes(3_456_789, { locale, maximumFractionDigits: 2 })).toBe('3.46 MB');
    expect(formatBytes(1.25, { locale, maximumFractionDigits: 2 })).toBe('1.25 B');
  });

  it('should format in the given locale', () => {
    expect(formatBytes(1500, { locale: 'de-DE' })).toBe('1,5 kB');
    expect(formatBytes(512, { locale: 'de-DE' })).toBe('512 B');
  });

  it('should keep the sign of negative counts', () => {
    expect(formatBytes(-512, { locale })).toBe('-512 B');
    expect(formatBytes(-1500, { locale })).toBe('-1.5 kB');
  });

  it('should throw for NaN and infinite values', () => {
    expect(() => formatBytes(NaN, { locale })).toThrow(RangeError);
    expect(() => formatBytes(Infinity, { locale })).toThrow(RangeError);
    expect(() => formatBytes(-Infinity, { locale })).toThrow(RangeError);
  });
});
