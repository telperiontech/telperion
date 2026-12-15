import { afterEach, describe, expect, it, vi } from 'vitest';

import { persistStorage, storagePersisted } from './storage-persistence';

describe.each([
  ['persistStorage', 'persist', persistStorage],
  ['storagePersisted', 'persisted', storagePersisted],
] as const)('%s', (_, method, read) => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([true, false])(`resolves with what navigator.storage.${method}() gives (%s)`, async answer => {
    const call = vi.fn(() => Promise.resolve(answer));

    vi.stubGlobal('navigator', { storage: { [method]: call } });

    await expect(read()).resolves.toBe(answer);
    expect(call).toHaveBeenCalledOnce();
  });

  it.each([
    ['no navigator', undefined],
    ['no navigator.storage', {}],
    [`no ${method}()`, { storage: {} }],
  ])('resolves with null with %s', async (_, navigator) => {
    vi.stubGlobal('navigator', navigator);

    await expect(read()).resolves.toBeNull();
  });
});
