import { computed, effect, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { localStorageSignal, provideLocalStorage } from './local-storage';

/** Lets the storage answer its first read (it loads asynchronously) and the effects run */
async function settle(): Promise<void> {
  TestBed.tick();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  TestBed.tick();
}

/**
 * A key given as a signal: whenever the key changes, every reader of the storage signal reads the new
 * key's value at once, and none pairs the new key with the value of the previous key.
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

      // An effect created before the storage signal runs before anything the signal sets up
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

  it('reads the new key\'s value right after the key changed, in the same task', async () => {
    const { key, ids, pair } = setup();

    await settle();
    expect(ids()).toBe('id-alice');

    key.set('bob');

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

  it('hands update() the new key\'s value', async () => {
    const { key, ids } = setup();

    await settle();
    key.set('bob');

    const updater = vi.fn((value: string | null | undefined) => value);

    ids.update(updater);
    // The write is asynchronous: let it land before the next test seeds the storage
    await settle();

    expect(updater).toHaveBeenCalledWith('id-bob');
  });

  it('gives asReadonly() the same value', async () => {
    const { key, ids } = setup();

    await settle();

    const readonly = ids.asReadonly();

    key.set('bob');
    expect(readonly()).toBe('id-bob');
  });
});

describe('storageSignal first delivery', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('app/device', JSON.stringify({ alice: 'id-alice' }));
    TestBed.configureTestingModule({ providers: [provideLocalStorage('app')] });
  });

  afterEach(() => localStorage.clear());

  it('reads undefined until the storage has answered its first read', async () => {
    const ids = TestBed.runInInjectionContext(() => localStorageSignal<string>('device', 'alice'));

    expect(ids()).toBeUndefined();

    await settle();
    expect(ids()).toBe('id-alice');
  });

  it('reads the stored value at once on a storage that has answered already', async () => {
    TestBed.runInInjectionContext(() => localStorageSignal<string>('device', 'alice'));
    await settle();

    const ids = TestBed.runInInjectionContext(() => localStorageSignal<string>('device', 'alice'));

    expect(ids()).toBe('id-alice');
  });
});
