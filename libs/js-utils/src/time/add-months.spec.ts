import { addMonths } from './add-months';

const from = (value: string) => addMonths.bind(null, new Date(value));

describe('addMonths', () => {
  it('moves a plain date by whole months', () => {
    expect(from('2025-01-15T00:00:00.000Z')(1).toISOString()).toBe('2025-02-15T00:00:00.000Z');
    expect(from('2025-01-15T00:00:00.000Z')(-1).toISOString()).toBe('2024-12-15T00:00:00.000Z');
  });

  it('crosses year boundaries', () => {
    expect(from('2025-11-30T00:00:00.000Z')(3).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(from('2025-02-15T00:00:00.000Z')(-14).toISOString()).toBe('2023-12-15T00:00:00.000Z');
  });

  it('clamps the day to the end of a shorter month', () => {
    expect(from('2025-01-31T00:00:00.000Z')(1).toISOString()).toBe('2025-02-28T00:00:00.000Z');
    expect(from('2024-01-31T00:00:00.000Z')(1).toISOString()).toBe('2024-02-29T00:00:00.000Z');
    expect(from('2025-05-31T00:00:00.000Z')(1).toISOString()).toBe('2025-06-30T00:00:00.000Z');
    expect(from('2025-03-31T00:00:00.000Z')(-1).toISOString()).toBe('2025-02-28T00:00:00.000Z');
  });

  it('does not carry a clamp over to later months', () => {
    expect(from('2025-01-31T00:00:00.000Z')(2).toISOString()).toBe('2025-03-31T00:00:00.000Z');
  });

  it('keeps the time of day', () => {
    expect(from('2025-01-31T23:59:59.999Z')(1).toISOString()).toBe('2025-02-28T23:59:59.999Z');
  });

  it('truncates fractional months', () => {
    expect(from('2025-01-15T00:00:00.000Z')(1.7).toISOString()).toBe('2025-02-15T00:00:00.000Z');
    expect(from('2025-01-15T00:00:00.000Z')(-1.7).toISOString()).toBe('2024-12-15T00:00:00.000Z');
  });

  it('does not change its input', () => {
    const date = new Date('2025-01-31T10:00:00.000Z');
    addMonths(date, 1);

    expect(date.toISOString()).toBe('2025-01-31T10:00:00.000Z');
  });
});
