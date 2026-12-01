import { retry } from '../promise/retry';
import { exponentialBackoff } from './exponential-backoff';

describe('exponentialBackoff', () => {
  it('doubles from the initial delay up to the maximum', () => {
    const backoff = exponentialBackoff({ initial: 1000, max: 10000 });

    expect([1, 2, 3, 4, 5, 6].map(backoff)).toEqual([1000, 2000, 4000, 8000, 10000, 10000]);
  });

  it('grows by the given factor', () => {
    const backoff = exponentialBackoff({ initial: 100, max: 100000, factor: 3 });

    expect([1, 2, 3].map(backoff)).toEqual([100, 300, 900]);
  });

  it('waits as long as the first attempt for attempts below 1', () => {
    const backoff = exponentialBackoff({ initial: 500, max: 5000 });

    expect(backoff(0)).toBe(500);
    expect(backoff(-3)).toBe(500);
  });

  it('never exceeds the maximum, even when the initial delay does', () => {
    expect(exponentialBackoff({ initial: 20000, max: 10000 })(1)).toBe(10000);
  });

  it('scales the delay by a random factor with full jitter', () => {
    const backoff = exponentialBackoff({ initial: 1000, max: 10000, jitter: 'full', random: () => 0.25 });

    expect([1, 2, 5].map(backoff)).toEqual([250, 500, 2500]);
  });

  it('uses Math.random for full jitter by default', () => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);

    expect(exponentialBackoff({ initial: 1000, max: 10000, jitter: 'full' })(2)).toBe(1000);

    random.mockRestore();
  });

  it('does not use randomness without jitter', () => {
    const random = jest.fn(() => 0);

    expect(exponentialBackoff({ initial: 1000, max: 10000, random })(1)).toBe(1000);
    expect(random).not.toHaveBeenCalled();
  });

  it('works as the delay of retry', async () => {
    jest.useFakeTimers();

    const task = jest.fn<Promise<string>, []>().mockRejectedValueOnce(new Error('1')).mockRejectedValueOnce(new Error('2')).mockResolvedValue('ok');
    const delay = jest.fn(exponentialBackoff({ initial: 100, max: 1000 }));
    const result = retry(task, { count: 3, delay });

    await jest.runAllTimersAsync();

    await expect(result).resolves.toBe('ok');
    expect(delay.mock.results.map(({ value }) => value)).toEqual([100, 200]);

    jest.useRealTimers();
  });
});
