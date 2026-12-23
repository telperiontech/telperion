import { days } from './days';
import { formatDuration, FormatDurationOptions } from './format-duration';
import { hours } from './hours';
import { minutes } from './minutes';
import { parseDuration } from './parse-duration';
import { seconds } from './seconds';

describe('Format Duration Function', () => {
  describe('short', () => {
    it.each([
      [0, '0s'],
      [seconds(42), '42s'],
      [minutes(3), '3m'],
      [minutes(3) + seconds(20), '3m 20s'],
      [hours(1) + minutes(4) + seconds(5), '1h 4m'],
      [days(25) + hours(15) + minutes(20), '25d 15h'],
      [days(400), '400d'],
    ])('should format %p as %p', (value, expected) => {
      expect(formatDuration(value)).toBe(expected);
    });

    it('should count the units from the largest one, leaving out the zero ones', () => {
      expect(formatDuration(hours(1) + seconds(5))).toBe('1h');
      expect(formatDuration(hours(1) + seconds(5), { units: 3 })).toBe('1h 5s');
      expect(formatDuration(days(1) + minutes(2), { units: 4 })).toBe('1d 2m');
    });

    it.each([
      [1, '1d'],
      [2, '1d 2h'],
      [3, '1d 2h 3m'],
      [4, '1d 2h 3m 4s'],
    ] as const)('should show at most %p units', (units, expected) => {
      expect(formatDuration(days(1) + hours(2) + minutes(3) + seconds(4), { units })).toBe(expected);
    });

    it('should read the same in every locale', () => {
      expect(formatDuration(200_000, { locale: 'ar-EG' })).toBe('3m 20s');
    });

    it.each(['45s', '15m', '2h', '30d'])('should write %p back as parseDuration read it', value => {
      expect(formatDuration(parseDuration(value))).toBe(value);
    });
  });

  describe('rounding', () => {
    it.each<[string, number, string, FormatDurationOptions]>([
      ['seconds into a minute', 59_600, '1m', {}],
      ['seconds into an hour', hours(1) - 400, '1h', {}],
      ['minutes into a day', days(1) - seconds(20), '1d', {}],
      ['hours into the days', days(2) - minutes(20), '2d', {}],
      ['a single unit into the next one', minutes(59) + seconds(40), '1h', { units: 1 }],
      ['a clock into the hours', hours(1) - 400, '1:00:00', { format: 'clock' }],
      ['a long text into an hour', hours(1) - 400, '1 hour', { format: 'long', locale: 'en' }],
    ])('should carry %s', (_, value, expected, options) => {
      expect(formatDuration(value, options)).toBe(expected);
    });

    it('should round to the nearest smallest unit shown by default', () => {
      expect(formatDuration(59_499)).toBe('59s');
      expect(formatDuration(hours(1) + minutes(4) + seconds(29))).toBe('1h 4m');
      expect(formatDuration(hours(1) + minutes(4) + seconds(30))).toBe('1h 5m');
    });

    it('should round down for time that passed', () => {
      expect(formatDuration(59_999, { rounding: 'down' })).toBe('59s');
      expect(formatDuration(999, { rounding: 'down' })).toBe('0s');
      expect(formatDuration(hours(2) - 1, { rounding: 'down' })).toBe('1h 59m');
    });

    it('should round up for time that is left', () => {
      expect(formatDuration(1, { rounding: 'up' })).toBe('1s');
      expect(formatDuration(59_001, { rounding: 'up' })).toBe('1m');
      expect(formatDuration(59_000, { rounding: 'up' })).toBe('59s');
    });

    it('should round less than a second to 0s or 1s', () => {
      expect(formatDuration(499)).toBe('0s');
      expect(formatDuration(500)).toBe('1s');
    });
  });

  describe('long', () => {
    const value = minutes(3) + seconds(20);

    it.each([
      ['en', '3 minutes, 20 seconds'],
      ['tr', '3 dakika 20 saniye'],
      ['de', '3 Minuten, 20 Sekunden'],
      ['ja', '3 分 20 秒'],
    ])('should use the words of %p', (locale, expected) => {
      expect(formatDuration(value, { format: 'long', locale })).toBe(expected);
    });

    it('should use singular forms', () => {
      expect(formatDuration(hours(1) + minutes(1), { format: 'long', locale: 'en' })).toBe('1 hour, 1 minute');
    });

    it('should format zero', () => {
      expect(formatDuration(0, { format: 'long', locale: 'en' })).toBe('0 seconds');
      expect(formatDuration(0, { format: 'long', locale: 'tr' })).toBe('0 saniye');
    });
  });

  describe('clock', () => {
    it.each([
      [0, '0:00'],
      [seconds(5), '0:05'],
      [minutes(3) + seconds(20), '3:20'],
      [hours(1) + minutes(2) + seconds(5), '1:02:05'],
      [days(1) + hours(1), '25:00:00'],
    ])('should format %p as %p', (value, expected) => {
      expect(formatDuration(value, { format: 'clock' })).toBe(expected);
    });

    it('should ignore units', () => {
      expect(formatDuration(hours(1) + minutes(2) + seconds(5), { format: 'clock', units: 1 })).toBe('1:02:05');
    });
  });

  describe('negative and non-finite values', () => {
    it.each<[string, FormatDurationOptions]>([
      ['-3m 20s', {}],
      ['-3:20', { format: 'clock' }],
      ['-3 minutes, 20 seconds', { format: 'long', locale: 'en' }],
    ])('should put one minus sign in front: %p', (expected, options) => {
      expect(formatDuration(-200_000, options)).toBe(expected);
    });

    it('should not sign what rounds to zero', () => {
      expect(formatDuration(-400)).toBe('0s');
      expect(formatDuration(-0, { format: 'long', locale: 'en' })).toBe('0 seconds');
      expect(formatDuration(-400, { format: 'clock' })).toBe('0:00');
    });

    it('should round by length', () => {
      expect(formatDuration(-59_600)).toBe('-1m');
      expect(formatDuration(-59_600, { rounding: 'down' })).toBe('-59s');
    });

    it.each([Number.NaN, Infinity, -Infinity])('should throw for %p', value => {
      expect(() => formatDuration(value)).toThrow(RangeError);
      expect(() => formatDuration(value)).toThrow(`got ${value}`);
    });
  });
});
