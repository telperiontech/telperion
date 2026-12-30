import { validUntil } from './valid-until';

describe('validUntil', () => {
  const values = (date: Date | number | null) => {
    const seen: unknown[] = [];
    validUntil(date, 'yes').subscribe({ next: value => seen.push(value), complete: () => seen.push('|') });

    return seen;
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('gives the value until the date, null after it', () => {
    const seen = values(new Date(Date.now() + 1000));

    expect(seen).toEqual(['yes']);
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual(['yes', null, '|']);
  });

  it('is null at once for a date that passed or is missing', () => {
    expect([values(Date.now() - 1), values(null)]).toEqual([[null, '|'], [null, '|']]);
  });

  it('waits longer than a timer of the browser can', () => {
    const days = 86_400_000;
    const seen = values(Date.now() + 60 * days);

    vi.advanceTimersByTime(59 * days);
    expect(seen).toEqual(['yes']);
    vi.advanceTimersByTime(days);
    expect(seen).toEqual(['yes', null, '|']);
  });
});
