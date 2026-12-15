import { inject, InjectionToken, Provider } from '@angular/core';
import { storageSignal, type StorageKeyType, type StorageSignal } from '@telperion/ng-pack/storage-signals';
import type { ReactiveChromeStorage } from '@telperion/reactive-storage/reactive-chrome-storage';

/**
 * One `chrome.storage` area as a storage-signals backend: the token its storage is provided under,
 * the provider that creates the storage with the app, and the signal factory that reads it.
 *
 * Every area goes through this one shape; only the storage it creates differs.
 *
 * @internal
 */
export class ChromeStorageBackend {
  readonly #token: InjectionToken<ReactiveChromeStorage>;

  /**
   * @param area - Name of the area, for the injection token's description
   * @param create - Creates the storage; called when the app first injects it, never at import time
   */
  constructor(area: string, private readonly create: () => ReactiveChromeStorage) {
    this.#token = new InjectionToken<ReactiveChromeStorage>(`Telperion Chrome ${area} Storage`);
  }

  /** Provides the area's storage, created once per app (root injector) */
  provide(): Provider {
    return { provide: this.#token, useFactory: this.create };
  }

  /** A signal of `key` in the item `store` of the area; call it in an injection context */
  signal<T>(store: string, key: StorageKeyType): StorageSignal<T> {
    return storageSignal<T>(inject(this.#token), store, key);
  }
}
