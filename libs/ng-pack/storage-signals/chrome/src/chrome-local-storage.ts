import type { Provider } from '@angular/core';
import { ReactiveChromeLocalStorage } from '@telperion/reactive-storage/reactive-chrome-local-storage';
import type { StorageKeyType, StorageSignal } from '@telperion/ng-pack/storage-signals';

import { ChromeStorageBackend } from './chrome-storage-backend';

const backend = new ChromeStorageBackend('Local', () => new ReactiveChromeLocalStorage());

/**
 * Provides the storage behind chromeLocalStorageSignal, on `chrome.storage.local`: kept on this device, 10 MB by default (unlimited with the `unlimitedStorage` permission).
 *
 * @returns An Angular provider configuration
 *
 * @remarks
 * Creates one `ReactiveChromeLocalStorage` (`@telperion/reactive-storage`) per app, when the app first
 * injects it: `chrome.storage.local` is read then, not when the config is evaluated.
 *
 * The area belongs to the extension alone, so there is no app name: each store is one item of the
 * area, named after the store, holding the store's value as it is (no JSON strings).
 *
 * @example
 * ```typescript
 * // app.config.ts of an extension page
 * import { ApplicationConfig } from '@angular/core';
 * import { provideChromeLocalStorage } from '@telperion/ng-pack/storage-signals/chrome';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [provideChromeLocalStorage()],
 * };
 * ```
 *
 * @public
 */
export function provideChromeLocalStorage(): Provider {
  return backend.provide();
}

/**
 * Creates a signal of a value in `chrome.storage.local`: kept on this device, 10 MB by default (unlimited with the `unlimitedStorage` permission).
 *
 * @template T - The type of value stored
 * @param store - The store: the item of the area the value lives in
 * @param key - The key within the store (dot notation reaches nested properties), or a signal of it
 * @returns A StorageSignal that follows the stored value
 *
 * @remarks
 * Must be called in an injection context, after {@link provideChromeLocalStorage}.
 *
 * **Changes from elsewhere:** the signal follows writes made in the service worker and other extension pages, through the area's `onChanged` event.
 *
 * **Timing:** `chrome.storage` answers asynchronously. The signal reads `undefined` until its effect
 * has run and the area has answered; a template simply renders again then. Code that must wait for
 * the stored value (a guard, a resolver) cannot rely on `await defer()` as with web storage: read
 * the area once instead, e.g. `firstValueFrom(new ReactiveChromeLocalStorage().get(store, key))`.
 *
 * @example
 * ```typescript
 * import { Component } from '@angular/core';
 * import { chromeLocalStorageSignal } from '@telperion/ng-pack/storage-signals/chrome';
 *
 * @Component({
 *   selector: 'app-theme',
 *   template: `<button (click)="theme.set(theme() === 'dark' ? 'light' : 'dark')">{{ theme() ?? 'light' }}</button>`,
 * })
 * export class ThemeComponent {
 *   readonly theme = chromeLocalStorageSignal<'light' | 'dark'>('settings', 'theme');
 * }
 * ```
 *
 * @throws Error if {@link provideChromeLocalStorage} was not called in application config
 *
 * @public
 */
export function chromeLocalStorageSignal<T>(store: string, key: StorageKeyType): StorageSignal<T> {
  return backend.signal<T>(store, key);
}
