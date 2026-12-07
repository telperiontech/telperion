import { addYears } from './add-years';

const from = (value: string) => addYears.bind(null, new Date(value));

describe('addYears', () => {
  it('moves a plain date by whole years', () => {
    expect(from('2025-06-15T00:00:00.000Z')(3).toISOString()).toBe('2028-06-15T00:00:00.000Z');
    expect(from('2025-06-15T00:00:00.000Z')(-2).toISOString()).toBe('2023-06-15T00:00:00.000Z');
  });

  it('returns an equal but new date for zero years', () => {
    const date = new Date('2025-06-15T00:00:00.000Z');
    const moved = addYears(date, 0);

    expect(moved).not.toBe(date);
    expect(moved.getTime()).toBe(date.getTime());
  });

  it('clamps 29 February to 28 February in a common year, forwards and backwards', () => {
    expect(from('2024-02-29T00:00:00.000Z')(1).toISOString()).toBe('2025-02-28T00:00:00.000Z');
    expect(from('2024-02-29T00:00:00.000Z')(-1).toISOString()).toBe('2023-02-28T00:00:00.000Z');
  });

  it('keeps 29 February when the target year is a leap year', () => {
    expect(from('2024-02-29T00:00:00.000Z')(4).toISOString()).toBe('2028-02-29T00:00:00.000Z');
    expect(from('2024-02-29T00:00:00.000Z')(-4).toISOString()).toBe('2020-02-29T00:00:00.000Z');
  });

  it('follows the Gregorian century rule', () => {
    expect(from('2096-02-29T00:00:00.000Z')(4).toISOString()).toBe('2100-02-28T00:00:00.000Z');
    expect(from('1996-02-29T00:00:00.000Z')(4).toISOString()).toBe('2000-02-29T00:00:00.000Z');
  });

  it('keeps the time of day', () => {
    expect(from('2024-02-29T23:59:59.999Z')(1).toISOString()).toBe('2025-02-28T23:59:59.999Z');
    expect(from('2025-03-01T08:15:30.250Z')(2).toISOString()).toBe('2027-03-01T08:15:30.250Z');
  });

  it('handles large spans', () => {
    expect(from('2025-06-15T12:00:00.000Z')(100).toISOString()).toBe('2125-06-15T12:00:00.000Z');
    expect(from('2024-02-29T12:00:00.000Z')(100).toISOString()).toBe('2124-02-29T12:00:00.000Z');
    expect(from('2024-02-29T12:00:00.000Z')(101).toISOString()).toBe('2125-02-28T12:00:00.000Z');
  });

  it('crosses into two-digit years without the Date.UTC 19xx mapping', () => {
    expect(from('2025-06-15T00:00:00.000Z')(-2000).getUTCFullYear()).toBe(25);
  });

  it('truncates fractional years', () => {
    expect(from('2025-06-15T00:00:00.000Z')(1.9).toISOString()).toBe('2026-06-15T00:00:00.000Z');
  });

  it('does not change its input', () => {
    const date = new Date('2024-02-29T10:00:00.000Z');
    addYears(date, 1);

    expect(date.toISOString()).toBe('2024-02-29T10:00:00.000Z');
  });
});
