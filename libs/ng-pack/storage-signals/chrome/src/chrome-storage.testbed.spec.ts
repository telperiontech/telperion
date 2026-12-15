import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { chromeLocalStorageSignal, provideChromeLocalStorage } from './chrome-local-storage';
import { chromeSessionStorageSignal, provideChromeSessionStorage } from './chrome-session-storage';
import { chromeSyncStorageSignal, provideChromeSyncStorage } from './chrome-sync-storage';

type Changes = Record<string, chrome.storage.StorageChange>;
type Listener = (changes: Changes) => void;

/**
 * A `chrome.storage.StorageArea` in memory that behaves like Chrome's: values are copied in and out,
 * and `onChanged` fires after the write resolves, for the items whose value changed.
 */
class FakeStorageArea {
  readonly #items = new Map<string, unknown>();
  readonly #listeners = new Set<Listener>();

  readonly onChanged = {
    addListener: (listener: Listener) => this.#listeners.add(listener),
    removeListener: (listener: Listener) => this.#listeners.delete(listener),
  };

  /** What the area holds now, as Chrome would hand it out */
  get items(): Record<string, unknown> {
    return structuredClone(Object.fromEntries(this.#items));
  }

  async get(keys: string | null): Promise<Record<string, unknown>> {
    const names = keys === null ? [...this.#items.keys()] : [keys].filter((key) => this.#items.has(key));

    return structuredClone(Object.fromEntries(names.map((name) => [name, this.#items.get(name)])));
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.#write(Object.entries(items).map(([key, value]) => [key, structuredClone(value)]));
  }

  async remove(key: string): Promise<void> {
    this.#write([[key, undefined]]);
  }

  #write(entries: [string, unknown][]) {
    const changes: Changes = Object.fromEntries(
      entries
        .filter(([key, value]) => JSON.stringify(this.#items.get(key)) !== JSON.stringify(value))
        .map(([key, value]) => [key, { oldValue: this.#items.get(key), newValue: value }]),
    );

    entries.forEach(([key, value]) => (value === undefined ? this.#items.delete(key) : this.#items.set(key, value)));

    if (Object.keys(changes).length) setTimeout(() => this.#listeners.forEach((listener) => listener(structuredClone(changes))));
  }
}

/** The `chrome.storage` areas of the fake extension, fresh for every test */
let areas: Record<'sync' | 'local' | 'session', FakeStorageArea>;

beforeEach(() => {
  areas = { sync: new FakeStorageArea(), local: new FakeStorageArea(), session: new FakeStorageArea() };
  vi.stubGlobal('chrome', { storage: areas });
});

afterEach(() => vi.unstubAllGlobals());

const backends = [
  ['sync', provideChromeSyncStorage, chromeSyncStorageSignal],
  ['local', provideChromeLocalStorage, chromeLocalStorageSignal],
  ['session', provideChromeSessionStorage, chromeSessionStorageSignal],
] as const;

describe.each(backends)('chrome.storage.%s signals', (area, provide, storageSignal) => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provide()] }));

  /** A signal of `key` in `store`, with its effect started */
  function create<T>(...args: Parameters<typeof storageSignal>) {
    const created = TestBed.runInInjectionContext(() => storageSignal<T>(...args));

    TestBed.tick();

    return created;
  }

  it('reads undefined until the area has answered, then the stored value', async () => {
    await areas[area].set({ settings: { theme: 'dark' } });

    const theme = create<string>('settings', 'theme');

    expect(theme()).toBeUndefined();
    await vi.waitFor(() => expect(theme()).toBe('dark'));
  });

  it('writes the store as one item of its own area', async () => {
    const theme = create<string>('settings', 'theme');

    theme.set('dark');

    await vi.waitFor(() => expect(areas[area].items).toEqual({ settings: { theme: 'dark' } }));
    await vi.waitFor(() => expect(theme()).toBe('dark'));
    expect(Object.entries(areas).filter(([name]) => name !== area).map(([, other]) => other.items)).toEqual([{}, {}]);
  });

  it('follows writes made in other extension contexts', async () => {
    const theme = create<string>('settings', 'theme');

    await areas[area].set({ settings: { theme: 'light' } });
    await vi.waitFor(() => expect(theme()).toBe('light'));

    await areas[area].remove('settings');
    await vi.waitFor(() => expect(theme()).toBeUndefined());
  });

  it('updates from the current value and deletes', async () => {
    const count = create<number>('counter', 'value');

    count.update((value) => (value ?? 0) + 1);
    await vi.waitFor(() => expect(count()).toBe(1));

    count.update((value) => (value ?? 0) + 1);
    await vi.waitFor(() => expect(areas[area].items).toEqual({ counter: { value: 2 } }));

    count.delete();
    await vi.waitFor(() => expect(count()).toBeUndefined());
  });

  it('follows a key given as a signal', async () => {
    await areas[area].set({ widgets: { clock: 'utc', weather: 'istanbul' } });

    const key = signal('clock');
    const widget = create<string>('widgets', key);

    await vi.waitFor(() => expect(widget()).toBe('utc'));

    key.set('weather');
    TestBed.tick();

    await vi.waitFor(() => expect(widget()).toBe('istanbul'));
  });

  it('shares one storage between the signals of an app', async () => {
    const first = create<string>('settings', 'theme');
    const second = create<string>('settings', 'theme');

    first.set('dark');

    await vi.waitFor(() => expect(second()).toBe('dark'));
  });
});

describe('chrome storage providers', () => {
  it('do not read chrome until the app injects the storage', () => {
    vi.unstubAllGlobals();

    expect(typeof (globalThis as { chrome?: unknown }).chrome).toBe('undefined');
    expect(() => backends.map(([, provide]) => provide())).not.toThrow();
  });
});
