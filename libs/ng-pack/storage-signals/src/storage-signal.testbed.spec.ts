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

/** Each write settles its promise when the signal reads the new value, however late the lock is granted */
describe('storageSignal writes', () => {
  const locks = Object.getOwnPropertyDescriptor(navigator, 'locks');

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('app/auth', JSON.stringify({ token: 'old' }));
    // jsdom has no Web Locks; browsers grant them in a later task
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (_name: string, task: () => Promise<unknown>) => {
          await new Promise<void>((resolve) => setTimeout(resolve, 10));

          return await task();
        },
      },
    });
    TestBed.configureTestingModule({ providers: [provideLocalStorage('app')] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'locks');
    Object.defineProperties(navigator, locks ? { locks } : {});
    localStorage.clear();
  });

  async function setup() {
    const [token, other] = TestBed.runInInjectionContext(() => [
      localStorageSignal<string>('auth', 'token'),
      localStorageSignal<string>('auth', 'token'),
    ]);

    await settle();

    return { token, other };
  }

  it('still reads the old value one tick after a write that nobody waited for', async () => {
    const { token } = await setup();
    const written = token.set('new');

    await settle();
    expect(token()).toBe('old');

    await written;
  });

  it('reads the new value, in every signal of the key, once set() has resolved', async () => {
    const { token, other } = await setup();

    await token.set('new');

    expect(token()).toBe('new');
    expect(other()).toBe('new');
  });

  it('reads the new value once update() has resolved', async () => {
    const { token } = await setup();

    await token.update((value) => `${value}er`);

    expect(token()).toBe('older');
  });

  it('reads undefined once delete() has resolved', async () => {
    const { token } = await setup();

    await token.delete();

    expect(token()).toBeUndefined();
  });

  it('rejects when the write failed, and keeps the old value', async () => {
    const { token } = await setup();

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('The quota has been exceeded');
    });

    await expect(token.set('new')).rejects.toThrow('The quota has been exceeded');
    expect(token()).toBe('old');
  });
});
