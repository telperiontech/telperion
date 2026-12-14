import { Subject, filter, fromEventPattern, map, merge, mergeMap } from 'rxjs';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import { makeAsyncIterator } from '@telperion/rx-utils/to-async-iteratable';

import { ReactiveStorage, ReactiveStorageChangeEvent } from './reactive-storage';

/** One write to the area, with what the area held for the store just before it */
interface ChromeStorageWrite<S> extends ReactiveStorageChangeEvent<S> {
  stored: unknown;
}

/**
 * Reactive storage on a `chrome.storage` area of a browser extension: `chrome.storage.sync`, `local`,
 * `session` or `managed` (read-only), or any other `chrome.storage.StorageArea`.
 *
 * Each store is one item of the area, named after the store, holding the store's value as it is
 * (the area serializes it; no JSON strings). The area belongs to the extension alone, so the item
 * names carry no app prefix. Existing items are read when the first value is requested.
 *
 * - Changes are observed through the area's `onChanged` event (Chrome 73+), so writes made from
 *   other extension contexts (the service worker, a popup, another tab, another instance, or
 *   another device for `sync`) reach the subscribers too.
 * - A write that leaves an item as it was fires no `onChanged` in Chrome; the instance then reports
 *   the write itself, so the returned Promise still resolves.
 * - `chrome` is read only through the area passed in, never at import time: the module can be
 *   imported where there is no extension API (tests, server-side rendering).
 * - Mind the area's quotas, e.g. `chrome.storage.sync` allows 8 KB per item and 120 writes a minute.
 *
 * The types come from `@types/chrome`: add it to your dev dependencies and to the `types` of your tsconfig.
 *
 * Example usage:
 * ```ts
 * import { ReactiveChromeStorage } from '@telperion/reactive-storage/reactive-chrome-storage';
 *
 * const storage = new ReactiveChromeStorage<'settings'>(chrome.storage.local);
 *
 * storage.get<'light' | 'dark'>('settings', 'theme').subscribe((theme) => console.log(theme));
 *
 * await storage.set('settings', 'theme', 'dark'); // item "settings" = { theme: 'dark' }
 * ```
 *
 * @template S - Store name type: a union of string literals restricts the store names you can use
 */
export class ReactiveChromeStorage<S extends string = string> extends ReactiveStorage<S> {
  /** Every write made through this instance, with the item's value before it */
  readonly #writes$ = new Subject<ChromeStorageWrite<S>>();

  /** Every change of a store: the area's `onChanged`, plus the writes Chrome does not report */
  readonly #changes$ = merge(
    // Every change of the area, from any context; one event per changed item
    fromEventPattern<Record<string, chrome.storage.StorageChange>>(
      (handler) => this.area.onChanged.addListener(handler),
      (handler) => this.area.onChanged.removeListener(handler),
    ).pipe(
      mergeMap((changes) => Object.entries(changes)),
      map(([storeName, { newValue }]): ReactiveStorageChangeEvent<S> => ({ storeName: storeName as S, value: newValue })),
    ),
    // Writes that left the item as it was: Chrome fires no `onChanged` for them
    this.#writes$.pipe(
      filter(({ value, stored }) => jsonEqual(value, stored)),
      map(({ storeName, value }): ReactiveStorageChangeEvent<S> => ({ storeName, value })),
    ),
  );

  /**
   * @param area - Storage area the stores are saved in, e.g. `chrome.storage.sync`
   */
  constructor(readonly area: chrome.storage.StorageArea) {
    super();
  }

  protected async [ReactiveStorage.Props.GET_ALL](): Promise<Record<string, unknown>> {
    return await this.area.get(null);
  }

  // Prefer an Observable's own async iterator (rxjs 8, or `@telperion/rx-utils/static/async-iterator`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  protected [ReactiveStorage.Props.CHANGES]: AsyncGenerator<ReactiveStorageChangeEvent<S>> = (this.#changes$ as any)[Symbol.asyncIterator]?.() ?? makeAsyncIterator(this.#changes$);

  protected async [ReactiveStorage.Props.SET](storeName: S, value: unknown): Promise<void> {
    const stored = await this.#stored(storeName);

    await this.area.set({ [storeName]: value });
    this.#writes$.next({ storeName, value, stored });
  }

  protected async [ReactiveStorage.Props.REMOVE](storeName: S): Promise<void> {
    const stored = await this.#stored(storeName);

    await this.area.remove(storeName);
    this.#writes$.next({ storeName, value: undefined, stored });
  }

  /** What the area holds for a store now, `undefined` when there is no item */
  async #stored(storeName: S): Promise<unknown> {
    const { [storeName]: stored } = await this.area.get(storeName);

    return stored;
  }
}
