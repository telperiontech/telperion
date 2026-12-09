import { fromLocalDateTimeInput, toLocalDateTimeInput } from './local-date-time-input';

describe('toLocalDateTimeInput', () => {
  it('shows an instant as the wall-clock time of a time zone', () => {
    expect(toLocalDateTimeInput('2026-12-10T09:45:30.123Z', { timeZone: 'Europe/Istanbul' })).toBe('2026-12-10T12:45');
    expect(toLocalDateTimeInput('2026-12-10T02:00:00Z', { timeZone: 'America/New_York' })).toBe('2026-12-09T21:00');
    expect(toLocalDateTimeInput('2026-07-01T00:00:00Z', { timeZone: 'America/New_York' })).toBe('2026-06-30T20:00');
    expect(toLocalDateTimeInput('2026-12-10T00:00:00Z', { timeZone: 'UTC' })).toBe('2026-12-10T00:00');
  });

  it('takes a Date, an ISO timestamp or epoch milliseconds', () => {
    const instant = '2026-12-10T09:45:00.000Z';

    expect(toLocalDateTimeInput(new Date(instant), { timeZone: 'UTC' })).toBe('2026-12-10T09:45');
    expect(toLocalDateTimeInput(Date.parse(instant), { timeZone: 'UTC' })).toBe('2026-12-10T09:45');
  });

  it('uses the runtime time zone by default', () => {
    const date = new Date(2026, 11, 10, 9, 5);

    expect(toLocalDateTimeInput(date)).toBe('2026-12-10T09:05');
  });

  it('gives an empty value for nothing and invalid dates', () => {
    expect(toLocalDateTimeInput(null)).toBe('');
    expect(toLocalDateTimeInput(undefined)).toBe('');
    expect(toLocalDateTimeInput('')).toBe('');
    expect(toLocalDateTimeInput('not a date')).toBe('');
    expect(toLocalDateTimeInput(new Date(Number.NaN))).toBe('');
  });
});

describe('fromLocalDateTimeInput', () => {
  it('reads a value as the wall-clock time of a time zone', () => {
    expect(fromLocalDateTimeInput('2026-12-10T12:45', { timeZone: 'Europe/Istanbul' })?.toISOString()).toBe('2026-12-10T09:45:00.000Z');
    expect(fromLocalDateTimeInput('2026-12-09T21:00', { timeZone: 'America/New_York' })?.toISOString()).toBe('2026-12-10T02:00:00.000Z');
    expect(fromLocalDateTimeInput('2026-06-30T20:00', { timeZone: 'America/New_York' })?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(fromLocalDateTimeInput('2026-12-10T00:00', { timeZone: 'Asia/Kolkata' })?.toISOString()).toBe('2026-12-09T18:30:00.000Z');
  });

  it('accepts seconds and milliseconds', () => {
    expect(fromLocalDateTimeInput('2026-12-10T12:45:30', { timeZone: 'UTC' })?.toISOString()).toBe('2026-12-10T12:45:30.000Z');
    expect(fromLocalDateTimeInput('2026-12-10T12:45:30.5', { timeZone: 'UTC' })?.toISOString()).toBe('2026-12-10T12:45:30.500Z');
  });

  it('uses the runtime time zone by default, like the Date constructor', () => {
    expect(fromLocalDateTimeInput('2026-12-10T09:05')?.getTime()).toBe(new Date(2026, 11, 10, 9, 5).getTime());
    expect(fromLocalDateTimeInput('2026-07-01T23:59')?.getTime()).toBe(new Date(2026, 6, 1, 23, 59).getTime());
  });

  it('moves a time that a daylight saving change skips forward by the gap', () => {
    // New York: 2026-03-08 02:00 EST → 03:00 EDT
    expect(fromLocalDateTimeInput('2026-03-08T02:30', { timeZone: 'America/New_York' })?.toISOString()).toBe('2026-03-08T07:30:00.000Z');
    // Berlin: 2026-03-29 02:00 CET → 03:00 CEST
    expect(fromLocalDateTimeInput('2026-03-29T02:30', { timeZone: 'Europe/Berlin' })?.toISOString()).toBe('2026-03-29T01:30:00.000Z');
  });

  it('reads a time that a daylight saving change repeats as its first occurrence', () => {
    // New York: 2026-11-01 02:00 EDT → 01:00 EST
    expect(fromLocalDateTimeInput('2026-11-01T01:30', { timeZone: 'America/New_York' })?.toISOString()).toBe('2026-11-01T05:30:00.000Z');
    // Berlin: 2026-10-25 03:00 CEST → 02:00 CET
    expect(fromLocalDateTimeInput('2026-10-25T02:30', { timeZone: 'Europe/Berlin' })?.toISOString()).toBe('2026-10-25T00:30:00.000Z');
  });

  it('gives null for an empty or malformed value', () => {
    expect(fromLocalDateTimeInput('')).toBeNull();
    expect(fromLocalDateTimeInput(null)).toBeNull();
    expect(fromLocalDateTimeInput(undefined)).toBeNull();
    expect(fromLocalDateTimeInput('2026-12-10')).toBeNull();
    expect(fromLocalDateTimeInput('2026-12-10T12:45Z')).toBeNull();
    expect(fromLocalDateTimeInput('2026-13-10T12:45')).toBeNull();
    expect(fromLocalDateTimeInput('tomorrow')).toBeNull();
  });

  it('reads back what toLocalDateTimeInput shows', () => {
    const instant = '2026-12-10T09:45:00.000Z';

    expect(fromLocalDateTimeInput(toLocalDateTimeInput(instant))?.toISOString()).toBe(instant);
    expect(toLocalDateTimeInput(fromLocalDateTimeInput('2026-12-10T12:45', { timeZone: 'Asia/Tokyo' }), { timeZone: 'Asia/Tokyo' }))
      .toBe('2026-12-10T12:45');
  });
});
