/**
 * @jest-environment node
 */
import { filter, firstValueFrom, take, toArray } from 'rxjs';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';

import { ReactiveChromeLocalStorage } from './reactive-chrome-local-storage';
import { ReactiveChromeSessionStorage } from './reactive-chrome-session-storage';
import { ReactiveChromeStorage } from './reactive-chrome-storage';
import { ReactiveChromeSyncStorage } from './reactive-chrome-sync-storage';

type Changes = Record<string, chrome.storage.StorageChange>;
type Listener = (changes: Changes) => void;

/**
 * A `chrome.storage.StorageArea` in memory that behaves like Chrome's: values are copied in and out,
 * `onChanged` fires after the write resolves, and only for items whose value really changed.
 */
class FakeStorageArea {
  readonly #items = new Map<string, unknown>();
  readonly #listeners = new Set<Listener>();

  readonly onChanged = {
    addListener: (listener: Listener) => this.#listeners.add(listener),
    removeListener: (listener: Listener) => this.#listeners.delete(listener),
    hasListener: (listener: Listener) => this.#listeners.has(listener),
    hasListeners: () => this.#listeners.size > 0,
  };

  get listenerCount() {
    return this.#listeners.size;
  }

  async get(keys: string | null): Promise<Record<string, unknown>> {
    const names = keys === null ? [...this.#items.keys()] : [keys].filter((key) => this.#items.has(key));

    return structuredClone(Object.fromEntries(names.map((name) => [name, this.#items.get(name)])));
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.#write(Object.entries(items).map(([key, value]) => [key, structuredClone(value)]));
  }

  /** Writes without firing onChanged, as if the event had been missed */
  setUnnoticed(items: Record<string, unknown>): void {
    Object.entries(items).forEach(([key, value]) => this.#items.set(key, structuredClone(value)));
  }

  async remove(key: string): Promise<void> {
    this.#write([[key, undefined]]);
  }

  #write(entries: [string, unknown][]) {
    const changes: Changes = Object.fromEntries(
      entries
        .filter(([key, value]) => !jsonEqual(this.#items.get(key), value))
        .map(([key, value]) => [key, { oldValue: this.#items.get(key), newValue: value }]),
    );

    entries.forEach(([key, value]) => (value === undefined ? this.#items.delete(key) : this.#items.set(key, value)));

    if (Object.keys(changes).length) setTimeout(() => this.#listeners.forEach((listener) => listener(structuredClone(changes))));
  }
}

const area = (fake: FakeStorageArea) => fake as unknown as chrome.storage.StorageArea;

describe('ReactiveChromeStorage', () => {
  it('needs no chrome global to be imported and used', async () => {
    expect(typeof (globalThis as { chrome?: unknown }).chrome).toBe('undefined');

    const storage = new ReactiveChromeStorage(area(new FakeStorageArea()));

    await storage.set('user', 'name', 'Ada');

    await expect(firstValueFrom(storage.get('user', 'name'))).resolves.toBe('Ada');
  });

  it('reads the items already in the area, one store per item', async () => {
    const fake = new FakeStorageArea();

    await fake.set({ user: { name: 'Ada' }, 'user.settings': { theme: 'dark' } });

    const storage = new ReactiveChromeStorage(area(fake));

    await expect(firstValueFrom(storage.get('user', 'name'))).resolves.toBe('Ada');
    await expect(firstValueFrom(storage.get('user.settings', 'theme'))).resolves.toBe('dark');
  });

  it('emits every change made through set() and saves the store as a plain value', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));
    const names = firstValueFrom(storage.get<string>('user', 'name').pipe(take(3), toArray()));

    await storage.set('user', 'name', 'Ada');
    await storage.set('user', 'name', 'Grace');

    await expect(names).resolves.toEqual([undefined, 'Ada', 'Grace']);
    await expect(fake.get('user')).resolves.toEqual({ user: { name: 'Grace' } });
  });

  it('emits changes made elsewhere in the extension', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));
    const themes = firstValueFrom(storage.get<string>('settings', 'theme').pipe(take(3), toArray()));

    await firstValueFrom(storage.get('settings')); // started listening
    await fake.set({ settings: { theme: 'dark' } });
    // A change is read from the area when its event arrives: wait for it, or only the removal is seen
    await firstValueFrom(storage.get('settings', 'theme').pipe(filter(Boolean)));
    await fake.remove('settings');

    await expect(themes).resolves.toEqual([undefined, 'dark', undefined]);
  });

  it('keeps two instances on the same area in step', async () => {
    const fake = new FakeStorageArea();
    const popup = new ReactiveChromeStorage(area(fake));
    const worker = new ReactiveChromeStorage(area(fake));
    const seen = firstValueFrom(worker.get('prefs', 'lang').pipe(filter(Boolean)));

    await popup.set('prefs', 'lang', 'tr');

    await expect(seen).resolves.toBe('tr');
  });

  it('resolves a write the area already holds, which fires no onChanged', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));

    await storage.set('user', 'name', 'Ada');
    // The area moved on without this instance hearing of it, e.g. before it started listening
    fake.setUnnoticed({ user: { name: 'Grace' } });

    await expect(storage.set('user', 'name', 'Grace')).resolves.toBeUndefined();
    await expect(firstValueFrom(storage.get('user', 'name'))).resolves.toBe('Grace');
  });

  it('writes onto what the area holds, not onto what the instance last saw', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));

    await storage.set('todos', 'items', ['a']);
    fake.setUnnoticed({ todos: { items: ['a', 'b'] } });
    await storage.push('todos', 'items', 'c');

    await expect(fake.get('todos')).resolves.toEqual({ todos: { items: ['a', 'b', 'c'] } });
  });

  it('stops listening to onChanged when destroyed', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));

    await storage.set('user', 'name', 'Ada');
    storage.destroy();

    expect(fake.listenerCount).toBe(0);
  });

  it('resolves deleting a store that does not exist', async () => {
    const storage = new ReactiveChromeStorage(area(new FakeStorageArea()));

    await expect(storage.delete('missing')).resolves.toBeUndefined();
  });

  it('emits a removal made through delete()', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));

    await storage.set('user', '', { name: 'Ada' });

    const removed = firstValueFrom(storage.get('user').pipe(filter((user) => user === undefined)));

    await storage.delete('user');

    await expect(removed).resolves.toBeUndefined();
    await expect(fake.get(null)).resolves.toEqual({});
  });

  it('listens to onChanged only once its stores are read', async () => {
    const fake = new FakeStorageArea();
    const storage = new ReactiveChromeStorage(area(fake));

    expect(fake.listenerCount).toBe(0);

    await firstValueFrom(storage.get('user'));
    await new Promise((resolve) => setTimeout(resolve));

    expect(fake.listenerCount).toBe(1);
  });
});

describe.each([
  ['sync', () => new ReactiveChromeSyncStorage()],
  ['local', () => new ReactiveChromeLocalStorage()],
  ['session', () => new ReactiveChromeSessionStorage()],
] as const)('ReactiveChrome storage on chrome.storage.%s', (name, create) => {
  const areas = { sync: new FakeStorageArea(), local: new FakeStorageArea(), session: new FakeStorageArea() };

  beforeAll(() => Object.assign(globalThis, { chrome: { storage: areas } }));
  afterAll(() => delete (globalThis as { chrome?: unknown }).chrome);

  it('saves its stores in that area', async () => {
    const storage = create();

    expect(storage.area).toBe(areas[name]);

    await storage.set('settings', 'theme', 'dark');

    await expect(areas[name].get('settings')).resolves.toEqual({ settings: { theme: 'dark' } });
  });
});
