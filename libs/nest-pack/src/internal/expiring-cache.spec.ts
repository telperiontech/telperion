import { ExpiringCache } from './expiring-cache';

describe('ExpiringCache', () => {
  it('loads a value once until it expires, also for callers that ask at the same time', async () => {
    const clock = { now: 0 };
    const cache = new ExpiringCache<number>(() => clock.now);
    const load = vi.fn(() => Promise.resolve({ value: load.mock.calls.length, ttl: 100 }));

    expect(await Promise.all([cache.get('a', load), cache.get('a', load)])).toEqual([1, 1]);
    clock.now = 99;
    expect(await cache.get('a', load)).toBe(1);
    clock.now = 100;
    expect(await cache.get('a', load)).toBe(2);
    cache.delete('a');
    expect(await cache.get('a', load)).toBe(3);
  });

  it('does not keep a load that failed', async () => {
    const cache = new ExpiringCache<string>();

    await expect(cache.get('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await cache.get('a', () => Promise.resolve({ value: 'up', ttl: 1_000 }))).toBe('up');
  });
});
