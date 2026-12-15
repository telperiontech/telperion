import { afterEach, describe, expect, it, vi } from 'vitest';

import { storageUsage } from './storage-usage';

describe('storageUsage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads usage and quota, and adds the free bytes and the percentage', async () => {
    vi.stubGlobal('navigator', { storage: { estimate: () => Promise.resolve({ usage: 250, quota: 1000 }) } });

    await expect(storageUsage()).resolves.toEqual({ usage: 250, quota: 1000, free: 750, percent: 25 });
  });

  it('counts missing numbers as 0', async () => {
    vi.stubGlobal('navigator', { storage: { estimate: () => Promise.resolve({}) } });

    await expect(storageUsage()).resolves.toEqual({ usage: 0, quota: 0, free: 0, percent: 0 });
  });

  it('keeps free at 0 and the percentage at 100 when usage passes the quota', async () => {
    vi.stubGlobal('navigator', { storage: { estimate: () => Promise.resolve({ usage: 1200, quota: 1000 }) } });

    await expect(storageUsage()).resolves.toEqual({ usage: 1200, quota: 1000, free: 0, percent: 100 });
  });

  it.each([
    ['no navigator', undefined],
    ['no navigator.storage', {}],
    ['no estimate()', { storage: {} }],
  ])('resolves with null with %s', async (_, navigator) => {
    vi.stubGlobal('navigator', navigator);

    await expect(storageUsage()).resolves.toBeNull();
  });

  it('rejects when the browser rejects', async () => {
    vi.stubGlobal('navigator', { storage: { estimate: () => Promise.reject(new TypeError('denied')) } });

    await expect(storageUsage()).rejects.toThrow('denied');
  });
});
