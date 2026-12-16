import { computed, effect, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { localStorageSignal, provideLocalStorage } from './local-storage';

/** Lets the storage answer its first read (it loads asynchronously) and the signal's effect deliver it */
async function settle(): Promise<void> {
  TestBed.tick();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  TestBed.tick();
}

/**
 * A key given as a signal: when it changes, nothing that reads the storage signal may pair the new key
 * with the value of the previous key, which is still the delivered one until the signal's effect re-runs.
 */
describe('storageSignal with a signal key', () => {
  type Pair = { key: string | undefined; value: unknown };

  function setup(options: { readerBefore?: boolean } = {}) {
    localStorage.clear();
    localStorage.setItem('app/device', JSON.stringify({ alice: 'id-alice', bob: 'id-bob' }));
    TestBed.configureTestingModule({ providers: [provideLocalStorage('app')] });

    return TestBed.runInInjectionContext(() => {
      const key = signal('alice');
      const seen: Pair[] = [];
      const holder: { ids?: () => unknown } = {};

      // An effect created before the storage signal runs before the signal's own effect
      if (options.readerBefore) effect(() => seen.push({ key: key(), value: holder.ids?.() }));

      const ids = localStorageSignal<string>('device', key);
      holder.ids = ids;

      if (!options.readerBefore) effect(() => seen.push({ key: key(), value: ids() }));

      return { key, ids, seen, pair: computed((): Pair => ({ key: key(), value: ids() })) };
    });
  }

  const expected: Record<string, string> = { alice: 'id-alice', bob: 'id-bob' };
  const mismatched = (pairs: Pair[]) => pairs.filter(({ key, value }) => value !== undefined && value !== expected[key ?? '']);

  afterEach(() => localStorage.clear());

  it('reads undefined, not the previous key\'s value, right after the key changed', async () => {
    const { key, ids, pair } = setup();
    await settle();
    expect(ids()).toBe('id-alice');

    key.set('bob');

    expect(ids()).toBeUndefined();
    expect(pair()).toEqual({ key: 'bob', value: undefined });
  });

  it('reads the new key\'s value once the signal\'s effect has run', async () => {
    const { key, ids, pair } = setup();
    await settle();

    key.set('bob');
    TestBed.tick();

    expect(ids()).toBe('id-bob');
    expect(pair()).toEqual({ key: 'bob', value: 'id-bob' });
  });

  it('never gives an effect the new key with the previous key\'s value', async () => {
    const { key, seen } = setup();
    await settle();

    key.set('bob');
    await settle();

    expect(mismatched(seen)).toEqual([]);
    expect(seen.at(-1)).toEqual({ key: 'bob', value: 'id-bob' });
  });

  it('never gives an effect created before the signal the previous key\'s value', async () => {
    const { key, seen } = setup({ readerBefore: true });
    await settle();

    key.set('bob');
    await settle();

    expect(mismatched(seen)).toEqual([]);
    expect(seen.at(-1)).toEqual({ key: 'bob', value: 'id-bob' });
  });

  it('never hands update() the previous key\'s value', async () => {
    const { key, ids } = setup();
    await settle();

    key.set('bob');

    const updater = vi.fn((value: string | null | undefined) => value ?? 'id-bob');
    ids.update(updater);
    // The write is asynchronous: let it land before the next test seeds the storage
    await settle();

    expect(updater).toHaveBeenCalledWith(undefined);
  });

  it('gives asReadonly() the same keyed value', async () => {
    const { key, ids } = setup();
    await settle();

    const readonly = ids.asReadonly();

    key.set('bob');
    expect(readonly()).toBeUndefined();

    TestBed.tick();
    expect(readonly()).toBe('id-bob');
  });
});
