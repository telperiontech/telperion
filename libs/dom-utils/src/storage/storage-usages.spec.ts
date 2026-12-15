import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { storageUsages } from './storage-usages';

/** `navigator.storage` with a usage the test sets */
class FakeStorageManager {
  usage = 100;
  readonly estimate = vi.fn(() => Promise.resolve({ usage: this.usage, quota: 1000 }));
}

describe('storageUsages', () => {
  let fake: FakeStorageManager;

  beforeEach(() => {
    vi.useFakeTimers();
    fake = new FakeStorageManager();
    vi.stubGlobal('navigator', { storage: fake });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reads right away, then after each interval', async () => {
    const usages = storageUsages({ interval: 1000 });

    expect((await usages.next()).value).toMatchObject({ usage: 100, percent: 10 });

    fake.usage = 400;

    const next = usages.next();

    await vi.advanceTimersByTimeAsync(999);
    expect(fake.estimate).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect((await next).value).toMatchObject({ usage: 400, free: 600, percent: 40 });
    await usages.return();
  });

  it('waits 30 seconds by default', async () => {
    const usages = storageUsages();

    await usages.next();

    const next = usages.next();

    await vi.advanceTimersByTimeAsync(30_000);
    expect((await next).done).toBe(false);
    expect(fake.estimate).toHaveBeenCalledTimes(2);
    await usages.return();
  });

  it('ends a waiting next() at once when the signal aborts, and clears the timer', async () => {
    const controller = new AbortController();
    const usages = storageUsages({ interval: 1000, signal: controller.signal });

    await usages.next();

    const pending = usages.next();

    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends while the usage is read when the signal aborts', async () => {
    const controller = new AbortController();

    fake.estimate.mockReturnValueOnce(new Promise(() => undefined));

    const pending = storageUsages({ signal: controller.signal }).next();

    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });
  });

  it('ends without a value when the signal has aborted already', async () => {
    const usages = storageUsages({ signal: AbortSignal.abort() });

    await expect(usages.next()).resolves.toEqual({ done: true, value: undefined });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the timer on return()', async () => {
    const usages = storageUsages({ interval: 1000 });

    await usages.next();

    const pending = usages.next();

    await vi.advanceTimersByTimeAsync(0);
    await usages.return();
    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends without a value where the Storage API is unavailable', async () => {
    vi.stubGlobal('navigator', {});

    await expect(storageUsages().next()).resolves.toEqual({ done: true, value: undefined });
  });
});
